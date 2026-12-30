"""Paired comparisons and conservative release checks for the locked spin panels."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path

import numpy as np
from propulsion_report import events
from .benchmark import timings, fingerprint
from .general_trial import weights
from .replay import recordings, replay
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD
from .spin_report import measure, mean
from .intercept_diagnostics import report as diagnose


def compare(rows, candidate, baseline='baseline'):
    matched = defaultdict(dict)
    for r in rows:
        if r['arm'] not in (baseline,candidate):
            continue
        key = r['family'], r['mode'], r['period']
        if r['arm'] in matched[key]:
            raise ValueError('Duplicate condition')
        matched[key][r['arm']] = r['hit']
    by_family = defaultdict(list)
    for (family,_,_),pair in matched.items():
        if len(pair)!=2:
            raise ValueError('Missing paired swim')
        by_family[family].append(pair[candidate]-pair[baseline])
    delta = np.array([np.mean(v) for v in by_family.values()])
    # Bootstrap family means, including every axis in each sampled family.
    values, counts = np.unique(delta,return_counts=True)
    boot = np.random.default_rng(13).multinomial(len(delta),counts/len(delta),size=10000)
    ci = np.quantile(boot@values/len(delta),[.025,.975])
    return dict(families=len(delta), difference=float(delta.mean()), ci95=ci.tolist(),
                degenerate=len(values)==1, discordance=float(np.mean([any(v) for v in by_family.values()])))


def design_size(groups, arm):
    """Upper-bound paired variance by the probability any axis disagrees.
    Round up to a full eight-family block so water and tilt stay balanced.
    """
    sizes = {}
    for lesson in ('fixed','moving'):
        for group,count in [('interpolation',2),('extrapolation',2),('regression',5)]:
            key = lesson+'/'+group
            row = groups.get(key,{}).get(arm)
            if not row or row['paired']['families']<8*count:
                continue
            n = row['paired']['families']
            d = row['paired']['discordance']
            z = 1.96
            upper = (d+z*z/(2*n)+z*math.sqrt(d*(1-d)/n+z*z/(4*n*n)))/(1+z*z/n)
            effect = .05 if group=='regression' else .10
            total = (z+.842)**2*upper/effect**2
            sizes[key] = 8*math.ceil(total/(8*count))
    return sizes


def stats(rows):
    result = {}
    for arm in sorted(set(r['arm'] for r in rows)):
        group = [r for r in rows if r['arm']==arm]
        data = dict(n=len(group),hits=sum(r['hit'] for r in group),
                    timeouts=sum(r['timeout'] for r in group), overrides=sum(r['overrides'] for r in group))
        for name in ('contact_deg','arrival_s','mae_1.0s','mae_2.0s','hidden_1s','confidence_brier'):
            data[name] = mean([r[name] for r in group])
        changes = [r['recovery']['from_change'] for r in group if 'recovery' in r]
        if changes:
            data.update(recovery_s=mean(changes),unrecovered=changes.count(None))
        if arm!='baseline':
            data['paired'] = compare(rows,arm)
        if arm=='retained' and any(r['arm']=='rotation' for r in rows):
            data['versus_rotation'] = compare(rows,arm,'rotation')
        result[arm]=data
    return result


def blockers(arm, groups, design, control, exact):
    reasons = []
    if design['split']!='final' or design['repeats']<8:
        reasons.append('Pilot only')
    if not exact:
        reasons.append('Replay incomplete')
    if not all(axis in groups for axis in ('varSpinH/interpolation','varSpinV/interpolation',
                                           'varSpinH/extrapolation','varSpinV/extrapolation')):
        reasons.append('Missing movement axis')
    if control[arm]['p95_ms']>=50:
        reasons.append('Latency')
    for lesson in ('fixed','moving'):
        for group in ('interpolation','extrapolation','regression'):
            key = lesson+'/'+group
            data = groups.get(key,{})
            if arm not in data:
                reasons.append('Missing '+key)
                continue
            p = data[arm]['paired']
            if p['degenerate'] or p['families']<8:
                reasons.append('Insufficient evidence '+key)
            if data[arm]['overrides']>data['baseline']['overrides']:
                reasons.append('More overrides '+key)
            if group=='regression':
                if p['ci95'][0]<-.05:
                    reasons.append('Regression '+key)
            elif p['difference']<.1 or p['ci95'][0]<=0:
                reasons.append('Hit criterion '+key)
    return reasons


def report(root, folder, check=False):
    design = json.loads((root/'design.json').read_text())
    episodes = recordings(root)
    state = events((root/'worker-8.log').read_text(errors='replace'))[0]
    rows = []
    for e in episodes:
        recorded = e['timing_sha256'] if e['arm']=='original' else e['adaptation']['adapter']
        if recorded!=design['arms'][e['arm']]:
            raise ValueError('Recorded weights differ from panel')
        r = measure(e,state)
        r.update(mode=e['task']['mode'],band=e['task']['band'])
        # Confidence concerns a useful one-second forecast (absolute error <= .2).
        truth = np.array([-state[k][0] for k in e['ack'].tolist()])
        error = abs(e['timing'][:-20,10].numpy()-truth[20:])
        hidden = e['timing'][:-20,2].numpy()==0
        r.update(hidden_1s=mean(error[hidden]),confidence_brier=None)
        if 'general' in e:
            conf = np.array([v[0] for v in e['general'][:-20]])
            r['confidence_brier'] = mean((conf-(error<=.2))**2)
            r['pre_sighting_ticks'] = next((i for i,v in enumerate(e['general']) if v[2] is not None),
                                           len(e['general']))
        rows.append(r)
    groups = defaultdict(list)
    for r in rows:
        for key in (r['lesson'],r['lesson']+'/'+r['group'],r['mode']+'/'+r['group'],
                    r['mode']+'/'+r['period']):
            groups[key].append(r)
    summary = {key:stats(v) for key,v in groups.items()}
    control = {}
    for arm,digest in design['arms'].items():
        if fingerprint(weights(arm,folder))!=digest:
            raise ValueError('Wrong candidate weights')
        control[arm] = timings(np.concatenate([e['control_ms'].numpy() for e in episodes if e['arm']==arm]))
    def save(exact):
        gates = {arm:blockers(arm,summary,design,control,exact) for arm in control if arm!='baseline'}
        result = dict(design=design,groups=summary,control=control,swims=rows,blockers=gates,replayed=exact)
        if design['split']=='dev':
            result['suggested_repeats'] = {arm:design_size(summary,arm) for arm in gates}
        (root/'general.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    save(False)
    for k in ('fixed','moving'):
        if k in summary:
            print(k,{a:(v['hits'],v['n'],round(v['contact_deg'] or 0,2)) for a,v in summary[k].items()},flush=True)
    diagnose(root)
    if check:
        for arm in control:
            replay(WORLD,STUDENT,root,steering=TURN,timing=CLOCK,pursuit=LEAD,
                   spin_arm=arm,adapter=weights(arm,folder))
        save(True)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--check',action='store_true')
    report(**vars(parser.parse_args()))
