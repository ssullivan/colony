"""Time savings and missed windows for matched slow approaches."""
import argparse
from pathlib import Path
import numpy as np
from .outer_audit import write,clocks,worker_log
from .replay import recordings


def pairs(root):
    frames,contacts=clocks(worker_log(root))
    episodes=recordings(root)
    indexed={}
    for e in episodes:
        t=e['task']
        key=e['seed'],t['mode'],t['mask_s']
        watches=e['outer']
        keys=e['ack'].tolist()
        finish=contacts.get(keys[-1])
        elapsed=None if finish is None else float(finish-frames[keys[0]][0])
        arcs=[(i,z) for i,z in enumerate(watches) if 'counter_angle' in z]
        choices=[i*.05+z['selected_s'] for i,z in enumerate(watches) if z.get('selected_s') is not None]
        indexed.setdefault(key,{})[e['arm']]=dict(
            result=e['terminal'],contact_s=elapsed,angle_deg=e.get('error_deg'),
            engaged_ticks=len(arcs),start_s=arcs[0][0]*.05 if arcs else None,
            intended_deg=float(np.degrees(arcs[0][1]['counter_angle'])) if arcs else None,
            switches=sum(abs(a-b)>3 for a,b in zip(choices,choices[1:])),
            recovery_ticks=sum(z.get('rescue',False) for z in watches))
    rows=[]
    for (seed,mode,mask),arms in indexed.items():
        base=arms['adaptive']
        for name,entry in arms.items():
            if name=='adaptive':
                continue
            common=entry['result']==base['result']=='paint'
            saved=base['contact_s']-entry['contact_s'] if common else None
            rows.append(dict(seed=seed,mode=mode,mask=mask,arm=name,adaptive=base['result'],
                             adaptive_s=base['contact_s'],**entry,saved_common_s=saved))
    write(root/'pairs.csv',rows)
    for name in sorted({r['arm'] for r in rows}):
        block=[r for r in rows if r['arm']==name]
        for active in ([False,True] if name in ('counter','shallow') else [False]):
            data=[r for r in block if not active or r['engaged_ticks']]
            saved=[r['saved_common_s'] for r in data if r['saved_common_s'] is not None]
            print(name,'engaged' if active else 'all',len(data),
                  'hits',sum(r['adaptive']=='paint' for r in data),sum(r['result']=='paint' for r in data),
                  'common',len(saved),'saved seconds',round(float(np.mean(saved)),3) if saved else None)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    pairs(parser.parse_args().root)
