"""Reconcile paired release decisions with physical first-touch outcomes."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import numpy as np

from advantage_panel import check,digest
from launch_advantage import rank,optics,validate
from window_audit import observe,rows
from window_model import finalists
from window_report import paired,summarize


def history(root,seed,sample,model,arm='Q',propulsion=None,spec=None):
    baseline,policy = [rows(root,seed,a) for a in ('K',arm)]
    j = sample.get('decision')
    changed = bool(sample.get('delay'))
    n = j+1 if changed else len(policy)
    if (len(baseline)<n or (not changed and len(baseline)!=n)):
        raise ValueError('Truncated or mismatched baseline')
    for key in ('sensors','pose','action','fin'):
        limit = j if changed and key in ('action','fin') else n
        if any(baseline[i][key]!=policy[i][key] for i in range(limit)):
            raise ValueError(f'{seed} changed {key} before release')
    eyes = [np.load(root/f'{seed}-{a}.npy',mmap_mode='r',allow_pickle=False)[:n] for a in ('K',arm)]
    if len(eyes[0])!=n or not np.array_equal(*eyes):
        raise ValueError('Different visual histories')
    if 'event' in sample:
        e = deepcopy(sample['event'])
        trace = baseline[j]['prediction']['feedback_input']
        if trace['phase']!='launch' or optics(trace)!=e['preview']['optics']:
            raise ValueError('Wrong proposed launch observation')
        if e['reason'] in ('predicted first-touch gain','keep scheduled launch'):
            if arm=='Y':
                from resweep import compare
                from resweep_replay import rebuild
                cache,envelope = rebuild(baseline,e,propulsion,spec['rotation_timing'],spec['rotation_ticks'])
                for o in e['options']:
                    o.pop('resweep',None)
                winner = compare(e,model,cache,envelope)
                if e['motor_state']!=sample['event']['motor_state']:
                    raise ValueError('Different motor state')
                for o,r in zip(e['options'],sample['event']['options'],strict=True):
                    if o.get('resweep')!=r.get('resweep'):
                        raise ValueError('Corrected contact did not reproduce')
            elif arm=='Z':
                from delay_choice import compare
                from delay_data import reconstruct
                winner = compare(e,model,reconstruct(baseline,j,propulsion))
                if e['motor_state']!=sample['event']['motor_state']:
                    raise ValueError('Motor prediction does not reproduce from the baseline observation')
            else:
                winner = rank(e,model)
            if winner!=e['chosen']:
                raise ValueError('Changed action under replay')
            for k in finalists(e['options']):
                if e['options'][k]['relative']!=sample['event']['options'][k]['relative']:
                    raise ValueError('Advantage did not reproduce')
    return n,sample['rescored_ms']


def describe(base,new):
    detail = paired(new,base)
    detail.update(current=summarize(base),advantage=summarize(new))
    return detail


def report(root,manifest):
    data = json.loads(manifest.read_text())
    check(data)
    spec,samples,_ = observe(root)
    if (spec['window_part']!='adv-test' or spec['decision_manifest']!=digest(manifest)
            or spec['tasks']!=data['parts']['adv-test'] or set(spec['arms'])!=set('KQ')):
        raise ValueError('Not the locked paired test')
    model = spec['window_model']
    validate(model)
    arms = {a:{r['seed']:r for r in samples if r['arm']==a} for a in 'KQ'}
    checks = [history(root,s,row,model) for s,row in arms['Q'].items()]
    exposures = sum(n for n,_ in checks)
    costs = {}
    for j,name in enumerate(('initial','release')):
        elapsed = [times[j] for _,times in checks if len(times)>j]
        costs[name] = dict(ticks=len(elapsed),over=sum(t>85 for t in elapsed),
                           p95_ms=float(np.percentile(elapsed,95)) if elapsed else None)
    cases = []
    for i,(s,path,_,mode,*_) in enumerate(spec['tasks']):
        b,q = arms['K'][s],arms['Q'][s]
        cases.append(dict(seed=s,path=path,standard=path==mode,subset='mixed' if i<16 else 'focused',
                          current=b['hit'],advantage=q['hit'],change=q['hit']-b['hit'],
                          error_deg=[b['error'],q['error']],choices=q.get('drive'),
                          delay=q.get('delay'),coast=q['gliding'],hold=q.get('hold_ticks',0),
                          reason=q.get('reason'),alternatives=[
                              {k:o.get(k) for k in ('drive','delay','relative','votes','rejected')}
                              for o in q.get('event',{}).get('options',[]) if o.get('finalist')]))
    conditions = dict(all=lambda r:True,mixed=lambda r:r['subset']=='mixed',
                      focused=lambda r:r['subset']=='focused',torus=lambda r:'Ring' in r['path'],
                      sphere=lambda r:'Ring' not in r['path'])
    for path in ('spinH','spinV','spinRingH','spinRingV'):
        conditions[path] = lambda r,p=path:r['path']==p
    for name,standard in [('regular',True),('varied',False)]:
        conditions['vertical_'+name] = lambda r,v=standard:r['path']=='spinRingV' and r['standard']==v
    for mode in (0,2,4):
        conditions['drive_'+str(mode)] = lambda r,d=mode:r['choices']==d
    scores = {}
    for k,f in conditions.items():
        ids = [r['seed'] for r in cases if f(r)]
        scores[k] = describe(*[[arms[a][s] for s in ids] for a in 'KQ'])
        b,q = scores[k]['current'],scores[k]['advantage']
        print(k,b['marks'],q['marks'],'of',len(ids),q['choices'])
    raw = json.loads((root/'rotation_report.json').read_text())
    timing = {a:dict(p95_ms=raw['comparison'][a]['p95_ms'],late_pct=raw['comparison'][a]['over_budget_pct'],
                     swims_over=sum(t['p95_ms']>85 for t in raw['trials'] if t['arm']==a)) for a in arms}
    print('Verified exposure pairs',exposures,timing)
    result = dict(cases=cases,matched_exposures=exposures,groups=scores,timing=timing,
                  choice_timing=costs)
    (root/'advantage_report.json').write_text(json.dumps(result,indent=2,allow_nan=False))


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    cli.add_argument('manifest',type=Path)
    args = cli.parse_args()
    report(args.root,args.manifest)
