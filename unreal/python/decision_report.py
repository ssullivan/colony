"""Paired first-touch and budget evaluation on the independent live panels."""
import argparse
import json
from pathlib import Path

import numpy as np

from decision_audit import audit_panel,launch_index
from decision_panel import digest,validate_manifest,OPTIONS
from steering_decision import select


def paired(samples,arm,base):
    differences = [t[arm]['marked']-t[base]['marked'] for t in samples]
    common = [t for t in samples if t[arm]['touched'] and t[base]['touched']]
    return dict(gains=differences.count(1),losses=differences.count(-1),
                difference=sum(differences),common=len(common),
                shared_medians={a:float(np.median([t[a]['error_deg'] for t in common]))
                                if common else None for a in (base,arm)})


def overview(samples,arms):
    scores = {}
    for a in arms:
        trials = [x[a] for x in samples]
        errors = [t['error_deg'] for t in trials if t['touched']]
        launches = [abs(t['schedule']['timing_error_s'])*1000 for t in trials
                    if t['schedule'].get('timing_error_s') is not None]
        scores[a] = dict(attempts=len(samples),marks=sum(t['marked'] for t in trials),
                         contacts=len(errors),timeouts=len(samples)-len(errors),
                         median_deg=float(np.median(errors)) if errors else None,
                         timing_coverage=len(launches),arrival_mae_ms=float(np.mean(launches)) if launches else None,
                         paired={b:paired(samples,a,b) for b in 'LCN' if b in arms and a!=b})
    return scores


def bootstrap(samples,arms,base):
    # Resample the entire four-task family. Preserve the number of standard
    # and varied blocks in every replicate.
    rng = np.random.default_rng(221002)
    size = len(samples)//4
    if size<2 or size%2:
        raise ValueError('Need matched standard/varied blocks')
    ix = rng.integers(0,size//2,size=(10000,size))*2+np.arange(size)%2
    # With only two blocks per regime, within-regime draws can be
    # identical. Also report unrestricted block draws as a sensitivity check.
    free = rng.integers(0,size,size=(10000,size))
    scores = {}
    for arm in arms:
        if arm==base:
            continue
        d = np.array([t[arm]['marked']-t[base]['marked'] for t in samples]).reshape(-1,4).sum(1)
        scores[arm] = dict(blocks=d.tolist(),delta_pp=100*float(d.mean())/4,
                           interval_pp=np.percentile(25*d[ix].mean(1),[2.5,97.5]).tolist(),
                           unrestricted_pp=np.percentile(25*d[free].mean(1),[2.5,97.5]).tolist(),
                           omit_one_pp=(25*(sum(d)-d)/(size-1)).tolist())
    return scores


def qualify(groups,comparison):
    # Independent comparison versus the frozen learned and combined fish.
    # Reserve L as the promotion control on the final unseen panel.
    def eligible(a):
        return (groups['all'][a]['marks']>max(groups['all'][b]['marks'] for b in 'NC')
                and all(groups['all'][a]['contacts']>=groups['all'][b]['contacts'] for b in 'NC')
                and all(groups[s][a]['marks']>=groups[s][b]['marks'] for s in ('sphere','torus') for b in 'NC')
                and comparison[a]['p95_within_budget'])
    viable = [a for a in 'GKJ' if eligible(a)]
    # Prefer one change to two when both pass, then more hits and lower latency.
    return min(viable,key=lambda a:(a=='J',-groups['all'][a]['marks'],comparison[a]['p95_ms'])) if viable else None


def outputs(root,seed,arms,part,rule):
    recs = {}
    for a in arms:
        rows = json.loads((root/f'{seed}-{a}.json').read_text())['diagnostic']
        idx = launch_index(rows)
        corrections = [r['prediction']['feedback'] for r in rows if 'feedback' in r['prediction']]
        decisions = [r['prediction']['decision'] for r in rows if 'decision' in r['prediction']]
        guide = [r['prediction']['sector_guidance'] for r in rows if 'sector_guidance' in r['prediction']]
        if any(d!=decisions[0] for d in decisions):
            raise ValueError('Changed decision after launch')
        choice = decisions[0] if decisions else None
        if idx is not None and a in 'GKJ':
            if not choice or choice['tick']!=idx:
                raise ValueError(f'{seed} {a} missing launch decision')
            if a in 'GJ' and choice['allow']!=select(rule,choice['inputs'])['allow']:
                raise ValueError('Launch selection mismatch')
            if not choice['allow'] and corrections:
                raise ValueError('Disallowed intervention')
        peak = max([0.]+[100*float(np.linalg.norm(f['adjust_m'])) for f in corrections])
        if peak>12.00001:
            raise ValueError('Excessive adjustment')
        recs[a] = dict(choice=choice,frames=len(rows),peak_cm=peak,active=sum(any(v['adjust_m']) for v in corrections),
                       sources={name:sum(x['source']==name for x in guide) for name in ('sector','original','abstain')},
                       actions=[(r['action'],r['fin']) for r in rows],launch=idx,
                       tracker_ms=[r['prediction']['sector_ms'] for r in rows if 'sector_ms' in r['prediction']])
    checks = {}
    if part=='compare':
        def equivalent(a,b,end=None):
            return recs[a]['actions'][:end]==recs[b]['actions'][:end]
        gate = recs['G']['choice']
        checks['same_choice'] = gate==recs['J']['choice']
        checks['same_prefix'] = all(recs[a]['launch']==recs['C']['launch'] and
                                    equivalent(a,'C',recs['C']['launch']) for a in OPTIONS)
        enabled = gate and gate['allow']
        checks['decision_matches_parent'] = equivalent('G','N' if enabled else 'C')
        checks['both_match_parent'] = equivalent('J','K' if enabled else 'C')
        checks['tracker_identical'] = equivalent('K','N')
    for a in arms:
        del recs[a]['actions']
    return recs,checks


def review(root,manifest):
    data = json.loads((root/'rotation_report.json').read_text())
    spec = json.loads((root/'experiment.json').read_text())
    saved = json.loads(manifest.read_text())
    validate_manifest(saved)
    part = spec['decision_part']
    if (spec['decision_manifest']!=digest(manifest) or spec['tasks']!=saved['parts'][part]
            or part not in ('compare','validate')):
        raise ValueError('Changed decision test panel')
    arms = spec['arms']
    samples = {}
    for trial in data['trials']:
        group = samples.setdefault(trial['seed'],{})
        if trial['arm'] in group:
            raise ValueError('Duplicate test case')
        group[trial['arm']] = trial
    episodes,alerts,actions = [],[],[]
    for i,(seed,path,*_) in enumerate(spec['tasks']):
        t = samples[seed]
        if set(t)!=set(arms):
            raise ValueError('Missing controller')
        recs,checks = outputs(root,seed,arms,part,spec['decision_rule'])
        sphere = 'Ring' not in path
        if any(not v for k,v in checks.items() if k!='tracker_identical' or sphere):
            alerts.append(dict(seed=seed,checks=checks))
        actions.append(dict(seed=seed,arms=recs,checks=checks))
        episodes.append(dict(t,path=path,shape='sphere' if sphere else 'torus',
                             regime='standard' if i%8<4 else 'varied'))
    groups = {name:overview([t for t in episodes if name in ('all',t['shape'],t['regime'],t['path'])],arms)
              for name in ('all','standard','varied','sphere','torus','spinH','spinV','spinRingH','spinRingV')}
    base = 'N' if part=='compare' else 'L'
    selection = qualify(groups,data['comparison']) if part=='compare' and not alerts else None
    audit = audit_panel(root)
    if any(not x['matched'] for x in audit['checks']):
        alerts.append('C and N histories differ')
        selection = None
    details = {}
    for a in arms:
        subset = [t[a] for t in episodes]
        arm = [x['arms'][a] for x in actions]
        costs = [t for x in arm for t in x['tracker_ms']]
        commits = [x['snapshots']['commit'] for x in audit['audits'] if x['arm']==a and 'commit' in x['snapshots']]
        sector_errors = [abs(x['paint_callback_deg']) for x in commits if x.get('paint_callback_deg') is not None]
        torus_ids = {x[a]['seed'] for x in episodes if x['shape']=='torus'}
        torus = [x['snapshots'].get('commit',{}).get('paint_callback_deg')
                 for x in audit['audits'] if x['arm']==a and x['seed'] in torus_ids]
        observed = [abs(x) for x in torus if x is not None]
        details[a] = dict(torus_launch_count=len(observed),
                          torus_launch_mae_deg=float(np.mean(observed)) if observed else None,
                          allowed=sum(bool(r['choice'] and r['choice']['allow']) for r in arm),
                          active=sum(r['active']>0 for r in arm),frames=sum(r['frames'] for r in arm),
                          sector_frames=sum(r['sources']['sector'] for r in arm),
                          tracker_p95_ms=float(np.percentile(costs,95)) if costs else None,
                          late_swims=sum(t['p95_ms']>spec['budget_ms'] for t in subset),
                          worst_swim_ms=max(t['p95_ms'] for t in subset),
                          launch_paint_coverage=len(sector_errors),
                          launch_paint_mae_deg=float(np.mean(sector_errors)) if sector_errors else None)
    out = dict(groups=groups,details=details,actions=actions,alerts=alerts,
               comparison=data['comparison'],candidate=selection,coverage=audit['coverage'],
               bootstrap=bootstrap(episodes,arms,base))
    if part=='compare':
        marks = {a:groups['all'][a]['marks'] for a in arms}
        out['interaction_hits'] = (marks['J']-marks['G'])-(marks['K']-marks['N'])
    (root/'decision_audit.json').write_text(json.dumps(audit,allow_nan=False))
    (root/'decision_report.json').write_text(json.dumps(out,indent=2,allow_nan=False))
    if selection:
        locked = dict(spec['decision_rule'],candidate=selection)
        path = root/'locked.json'
        if path.exists() and json.loads(path.read_text())!=locked:
            raise ValueError('Existing candidate differs')
        if not path.exists():
            path.write_text(json.dumps(locked,indent=2,allow_nan=False))
    return out


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    cli.add_argument('manifest',type=Path)
    args = cli.parse_args()
    results = review(args.root,args.manifest)
    print('Scores',{a:(x['marks'],x['contacts'],x['p95_ms']) for a,x in results['comparison'].items()})
    print('Alerts',results['alerts'],'candidate',results['candidate'])
