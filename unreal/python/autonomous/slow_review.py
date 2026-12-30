"""Paired slow rotation review. A screen never changes the deployed controller."""
import argparse
from pathlib import Path
import json
import numpy as np
from .general_report import compare
from .outer_review import required


def summarize(rows,arm):
    base={(r['family'],r['mode'],r['mask']):r for r in rows if r['arm']=='adaptive'}
    block=[r for r in rows if r['arm']==arm]
    pair=compare([dict(r,period=(r['period'],r['mask'])) for r in rows],arm,'adaptive')
    common=[]
    for r in block:
        other=base[r['family'],r['mode'],r['mask']]
        if r['hit'] and other['hit']:
            common.append(other['arrival_s']-r['arrival_s'])
    def counts(group):
        return dict(hits=sum(r['hit'] for r in group),timeouts=sum(r['timeout'] for r in group),
                    overrides=sum(r['overrides'] for r in group),late=sum(
                        (r['window_error_ms'] or 0)<0 and not r['hit'] for r in group),
                    full_mask=sum(r['mask']>0 and r['masked_ticks']>=20*r['mask'] for r in group))
    return dict(paired=pair,n=len(block),common_hits=len(common),
                saved_seconds_common=float(np.mean(common)) if common else None,
                adaptive=counts(base.values()),candidate=counts(block))


def review(reports,arm):
    if len({report['design']['manifest'] for report in reports})!=1:
        raise ValueError('Use one locked scenario manifest')
    issues=[]
    locked=[r['design'].get('sources') for r in reports if r['design']['panel']!='dev']
    if locked and (not locked[0] or any(s!=locked[0] for s in locked)):
        issues.append('missing or inconsistent source hashes')
    results={}
    needed=None
    for report in reports:
        d=report['design']
        if not report['replayed']:
            issues.append('unverified replay')
        if arm not in d['arms'] or d['arms'][arm]!=d['arms']['adaptive']:
            raise ValueError('Missing arm or mismatched weights')
        if report['control'][arm]['p95_ms']>=50:
            issues.append(d['panel']+' latency')
        for group in ('fast','slow','control'):
            for lesson in ('fixed','moving'):
                rows=[r for r in report['rows'] if r['group']==group and r['lesson']==lesson]
                if not rows:
                    continue
                key='/'.join([d['panel'],group,lesson,d.get('channel','paint')])
                if key in results:
                    raise ValueError('Duplicate panel group')
                result=results[key]=summarize(rows,arm)
                paired=result['paired']
                if d['panel']=='dev' and group=='slow' and lesson=='moving':
                    needed=required(paired)
                    continue
                if any(result['candidate'][k]>result['adaptive'][k] for k in ('timeouts','overrides')):
                    issues.append(key+' increased timeouts or overrides')
                if any(d['masks']):
                    if d['panel']=='early' and d.get('channel','paint')=='paint':
                        if (min(d['masks'])<8 or paired['ci95'][0]<=0 or paired['degenerate']
                                or not min(result[a]['full_mask'] for a in ('adaptive','candidate'))):
                            issues.append(key+' sustained mask gain not established')
                elif d['panel']=='confirm' and group=='slow' and lesson=='moving':
                    if paired['difference']<.10 or paired['ci95'][0]<=0 or paired['degenerate']:
                        issues.append(key+' slow gain not established')
                elif d['panel']!='stress' and (paired['degenerate'] or paired['ci95'][0]<-.05):
                    issues.append(key+' cannot exclude a five point regression')
    for key in ('confirm/slow/moving','confirm/slow/fixed','confirm/fast/moving',
                'stress/slow/moving','regression/control/moving','boundary/control/moving','early/slow/moving'):
        if key+'/paint' not in results:
            issues.append('missing '+key)
    main=results.get('confirm/slow/moving/paint')
    if not needed or not main or main['paired']['families']<needed:
        issues.append('below pilot sizing')
    return dict(arm=arm,required_families=needed,results=results,issues=issues,criteria_met=not issues)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('arm')
    p.add_argument('roots',type=Path,nargs='+')
    args=p.parse_args()
    print(json.dumps(review([json.loads((root/'scores.json').read_text()) for root in args.roots],args.arm),indent=2))
