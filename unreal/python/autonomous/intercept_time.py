"""Time to a painted first touch. Failures retain the entire available budget."""
from collections import defaultdict
from pathlib import Path
import argparse
import json
import numpy as np
from .outer_audit import clocks,worker_log,write
from .live import trial_limit
from .policy import DT
from .replay import recordings


def timing(rows,deadline):
    summary={}
    for arm in sorted({r['arm'] for r in rows}):
        block=[r for r in rows if r['arm']==arm]
        successful=[r['seconds'] for r in block if r['hit']]
        at=sorted({min(deadline,t) for t in (5.,8.,10.,12.,16.75,20.,25.,30.,40.,deadline)})
        summary[arm]=dict(n=len(block),hits=len(successful),timeouts=sum(r['timeout'] for r in block),
                          success_by_s={str(t):sum(s<=t+1e-5 for s in successful) for t in at},
                          mean_success_s=float(np.mean(successful)) if successful else None,
                          restricted_mean_s=float(np.mean([r['seconds'] if r['hit'] else deadline for r in block])))
        if arm=='adaptive':
            continue
        base={(r['family'],r['mode'],r['mask']):r for r in rows if r['arm']=='adaptive'}
        if not base:
            continue
        paired=defaultdict(list)
        common=[]
        for r in block:
            other=base.pop((r['family'],r['mode'],r['mask']))
            if r['hit'] and other['hit']:
                common.append(other['seconds']-r['seconds'])
            paired[r['family']].append((other['seconds'] if other['hit'] else deadline)
                                       -(r['seconds'] if r['hit'] else deadline))
        if base:
            raise ValueError('Incomplete matched approaches')
        delta=np.array([np.mean(x) for x in paired.values()])
        draws=np.random.default_rng(31).choice(delta,(10000,len(delta))).mean(axis=1)
        summary[arm].update(saved_s=float(delta.mean()),ci95=np.quantile(draws,[.025,.975]).tolist(),
                            common_hits=len(common),common_saved_s=float(np.mean(common)) if common else None)
    return summary


def evaluate(root):
    frames,contacts=clocks(worker_log(root))
    rows=[]
    from rotation_panel import tilt
    episodes=recordings(root)
    ticks={trial_limit(e['task']) for e in episodes}
    if len(ticks)!=1:
        raise ValueError('Use one shared time budget')
    deadline=ticks.pop()*DT
    for e in episodes:
        t=e['task']
        first,last=int(e['ack'][0]),int(e['ack'][-1])
        hit=e['terminal']=='paint'
        elapsed=float(contacts[last]-frames[first][0]) if last in contacts else None
        if hit and (elapsed is None or not 0<=elapsed<=deadline+1e-4):
            raise ValueError('Missing physical hit time')
        rows.append(dict(seed=e['seed'],family=e['family'],arm=e['arm'],mode=t['mode'],mask=t['mask_s'],
                         period=t['spin'][0],tilt_deg=tilt(e['seed']),direction=-1 if e['seed']&2 else 1,
                         hit=int(hit),timeout=int(e['terminal']=='timeout'),terminal=e['terminal'],
                         seconds=elapsed,cost_s=elapsed if hit else deadline,deadline_s=deadline))
    groups=defaultdict(list)
    for r in rows:
        for key in ('all',r['mode'],'fixed' if r['mode']=='spinTilt' else 'moving',
                    'period/'+str(r['period']),'tilt/'+str(int(abs(r['tilt_deg']))//15*15),
                    'direction/'+str(r['direction'])):
            groups[key].append(r)
    result=dict(deadline=deadline,stats={key:timing(v,deadline) for key,v in groups.items()})
    write(root/'times.csv',rows)
    (root/'times.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    print(root.name,deadline,[(a,v['hits'],v['n'],round(v['restricted_mean_s'],3))
                             for a,v in result['stats']['all'].items()])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('roots',type=Path,nargs='+')
    for root in p.parse_args().roots:
        evaluate(root)
