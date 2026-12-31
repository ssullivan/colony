"""Compare validated, matched surface swims and audit planning latency."""
import argparse
import csv
from pathlib import Path

import numpy as np

from .edge_calibration import Calibration
from .outer_audit import write
from .replay import recordings

PREFIX = {'surface_sync':'','spike_margin':'spike_','surface_quick':'quick_','surface_turn':'turn_'}


def check_blackout(eyes,visible,start,duration):
    """Verify actual stereo inputs independently of the requested mask."""
    stop = start+duration
    if start<0 or duration<=0 or stop>len(visible) or len(eyes)!=len(visible)+1:
        raise ValueError('Incomplete blackout')
    hidden = np.zeros(len(visible),dtype=bool)
    hidden[start:stop] = True
    if np.any(eyes[start:stop]) or not np.array_equal(visible,~hidden):
        raise ValueError('Incorrect blackout frames')
    for i in (start-1,stop):
        if 0<=i<len(visible) and not all(np.any(eye) for eye in eyes[i]):
            raise ValueError('Missing stereo frame beside blackout')


def collect(panels,shapes=None):
    cal = Calibration()
    tasks,rows = {},{}
    for panel in panels:
        with (panel/'shapes.csv').open() as f:
            scores = {int(row['seed']):row for row in csv.DictReader(f)}
        for e in recordings(panel):
            seed,arm = e['seed'],e['arm']
            score = scores.pop(seed)
            if shapes and e['task']['lesson'] not in shapes:
                continue
            if seed%(61<<22) in cal.families:
                raise ValueError('Calibration family in evaluation')
            if e['task']!=tasks.setdefault(seed,e['task']) or e['task'].get('worker_hz')!=120:
                raise ValueError('Mismatched tasks or physics rate')
            if e['terminal']!=score['terminal'] or int(score['hit'])!=int(e['terminal']=='paint'):
                raise ValueError('Score disagrees with recording')
            if arm!='glimpse' and e.get('edge_sha256')!=cal.sha256:
                raise ValueError('Mismatched stereo weights')
            row = rows.setdefault(seed,{k:score[k] for k in
                ('seed','shape','axis','period','spin_sign','initial_phase_deg','tilt_deg')})
            if arm+'_hit' in row:
                raise ValueError('Repeated arm and seed')
            for k in ('hit','angle_deg','seconds'):
                row[arm+'_'+k] = score[k]
            start,duration = e['task']['blackout']
            if duration:
                check_blackout(np.load(e['source'],mmap_mode='r'),np.asarray(e['visible']),start,duration)
                row.update(blackout_start_tick=start,blackout_ticks=duration)
            if arm in PREFIX:
                trace = e.get('ring_plan',e.get('outer',[]))
                times = np.asarray(e['control_ms'])
                plan = [i for i,r in enumerate(trace) if 'hull_plan' in r]
                if len(plan)>1:
                    raise ValueError('Multiple initial plans')
                stats = dict(plan_tick=plan[0] if plan else None,
                           plan_ms=round(float(times[plan[0]]),3) if plan else None,
                           p95_ms=round(float(np.percentile(times,95)),3),
                           max_ms=round(float(times.max()),3),over_85=int((times>85).sum()),
                           decisions=len(times))
                prefix = PREFIX[arm]
                row.update({prefix+k:v for k,v in stats.items()})
        if scores:
            raise ValueError('Missing recordings')
    return list(rows.values())


def report(rows,arms):
    for arm in arms:
        hits = [row for row in rows if int(row[arm+'_hit'])]
        print(arm,len(hits),'/',len(rows),'median successful seconds',
              round(float(np.median([float(row[arm+'_seconds']) for row in hits])),3) if hits else None)
    for name,prefix in PREFIX.items():
        if name not in arms:
            continue
        print(name,'plans',sum(r[prefix+'plan_tick'] is not None for r in rows),
              'over 85 ms',sum(r[prefix+'over_85'] for r in rows),'/',sum(r[prefix+'decisions'] for r in rows),
              'worst swim p95',max(r[prefix+'p95_ms'] for r in rows),'peak',max(r[prefix+'max_ms'] for r in rows))
    for a,b in [('glimpse','surface_sync'),('surface_sync','spike_margin'),('spike_margin','surface_quick'),
                ('surface_quick','surface_turn')]:
        if a not in arms or b not in arms:
            continue
        delta = [float(r[b+'_seconds'])-float(r[a+'_seconds']) for r in rows
                 if int(r[b+'_hit']) and int(r[a+'_hit'])]
        if delta:
            print(a,b,'paired hits',len(delta),'median time change',round(float(np.median(delta)),4))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--shapes',nargs='+')
    args = parser.parse_args()
    rows = collect(args.panels,args.shapes)
    arms = sorted({key[:-4] for row in rows for key in row if key.endswith('_hit')})
    if not arms or any(arm+'_hit' not in row for row in rows for arm in arms):
        raise ValueError('Expected identical starts for each controller')
    for period in sorted({row['period'] for row in rows}):
        print(period)
        report([row for row in rows if row['period']==period],arms)
    print('Overall')
    report(rows,arms)
    write(args.out,rows)
