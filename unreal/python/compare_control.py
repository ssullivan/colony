"""Validate paired control records and compute percentiles from individual ticks."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np


def read(path):
    return json.loads(path.read_text())


def stats(swims):
    elapsed = np.concatenate([a[:,0] for a in swims])
    cycle = np.concatenate([a[:,1] for a in swims])
    refresh = np.concatenate([np.arange(len(a))%3==0 for a in swims])
    streak = 0
    for a in swims:
        gaps = np.flatnonzero(np.r_[True,a[:,0]<=CONTROL_BUDGET_MS,True])
        streak = max(streak,int(np.diff(gaps).max())-1)
    return dict(ticks=len(elapsed),p50=float(np.median(elapsed)),p95=float(np.percentile(elapsed,95)),
                p99=float(np.percentile(elapsed,99)),maximum=float(elapsed.max()),
                cycle_p95=float(np.percentile(cycle,95)),steps_s=float(1000/cycle.mean()),
                refresh=float(np.percentile(elapsed[refresh],95)),other=float(np.percentile(elapsed[~refresh],95)),
                cold_p95=float(np.percentile([a[0,0] for a in swims],95)),
                budget_ms=CONTROL_BUDGET_MS,late=int((elapsed>CONTROL_BUDGET_MS).sum()),max_streak=streak)


def comparable(r):
    for key in ('control_ms','cycle_ms','planning_ms','perception_ms','observation_clock','command_clock','ack'):
        r.pop(key,None)
    for key in list(r['tracking']):
        if key.endswith('_ms'):
            del r['tracking'][key]
    if r.get('reef'):
        r['reef'].pop('ms',None)
    return r


def checksum(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def compare(before,after,full=False):
    reference = read(before/'results.json')['trials']
    current = read(after/'results.json')['trials']
    if full and set(reference)!=set(current):
        raise ValueError('Incomplete benchmark')
    samples,blocks,totals = {},{},{}
    for key,item in sorted(current.items()):
        dirs = [Path(d[key]['folder']) for d in (reference,current)]
        a,b = [read(f/'trial.json') for f in dirs]
        for field in ('seeds','beacons','vision','order','objective','target_path','size','pulse_offset',
                      'route_hash','baseline_route_hash','arms','motor_adaptation','threads','torch'):
            if a[field]!=b[field]:
                raise ValueError((key,field))
        if sorted(a['files'].values())!=sorted(b['files'].values()):
            raise ValueError('Checkpoint or worker changed')
        blocks[key] = {}
        for arm in a['arms']:
            group = item['group']+'-'+('timed' if item['timed'] else 'moving')+'-'+arm
            count = len(a['seeds'])
            scope = [[],[]]
            mismatch = dict(frames=0,actions=0,sensors=0,diagnostics=0,eye_streams=0,outcomes=0)
            for i in range(count):
                trace = f'gaze-{i}-{arm}.json'
                old,new = [read(f/trace)['diagnostic'] for f in dirs]
                for group_samples,rows in zip(scope,(old,new)):
                    group_samples.append(np.array([[r['control_ms'],r['cycle_ms']] for r in rows]))
                mismatch['frames'] += abs(len(old)-len(new))
                if full:
                    mismatch['eye_streams'] += len({checksum((p/trace).with_suffix('.npy')) for p in dirs})!=1
                for x,y in zip(old,new):
                    mismatch['actions'] += x['action']!=y['action']
                    mismatch['sensors'] += x['sensors']!=y['sensors']
                    mismatch['diagnostics'] += comparable(x)!=comparable(y)
                mismatch['outcomes'] += reference[key][arm][i]!=item[arm][i]
            result = dict(before=stats(scope[0]),after=stats(scope[1]),differences=mismatch)
            blocks[key][arm] = result
            for name in (group,arm):
                target = samples.setdefault(name,[[],[]])
                target[0].extend(scope[0])
                target[1].extend(scope[1])
            for k,v in mismatch.items():
                totals[k] = totals.get(k,0)+v
    groups = {k:dict(before=stats(a),after=stats(b)) for k,(a,b) in samples.items()}
    print('Mismatches',totals)
    for k,d in groups.items():
        print(k,*[round(d[v]['p95'],2) for v in ('before','after')],d['after']['late'],d['after']['ticks'])
    (after/'parity.json').write_text(json.dumps(dict(full=full,groups=groups,blocks=blocks,differences=totals),indent=2))
    write_report(after,groups,blocks,totals,full)


def write_report(after,groups,blocks,totals,full):
    body = ['# Controller benchmark','',
            'Each fish uses its own frozen weights in both runs. Current is the established multi-opening fish. Directional is the stereo interception candidate. All times are in milliseconds.','',
            f'| Fish and task | Reference p95 | Optimized p95 | Optimized p99 | Over {CONTROL_BUDGET_MS} ms | Actions | Full cycle p95 |',
            '|---|---:|---:|---:|---:|---:|---:|']
    for k,d in groups.items():
        a,b = d['before'],d['after']
        body.append(f"| {k} | {a['p95']:.1f} | {b['p95']:.1f} | {b['p99']:.1f} | {b['late']} | {b['ticks']} | {b['cycle_p95']:.1f} |")
    body.extend(['','## Per-condition control p95','','| Reef block | Current before | Current after | Directional before | Directional after |','|---|---:|---:|---:|---:|'])
    for k,d in blocks.items():
        body.append('| '+k+' | '+' | '.join(f"{d[arm][mode]['p95']:.2f}" for arm in ('current','directional') for mode in ('before','after'))+' |')
    body.extend(['','## Parity',''])
    for k,v in totals.items():
        if full or k!='eye_streams':
            body.append(f'* {k} differences — {v}')
    body.extend(['','Frames count unequal trace lengths. Actions and sensors compare corresponding ticks. Diagnostics include steering, gaze, perception, map statistics and planner decisions, excluding timers and transport sequence numbers. Eye streams compare SHA-256 of complete recorded pairs when full verification is enabled. Outcomes compare the complete offline scoring record for each swim.',
                 '', 'Control latency runs from observation processing to command issue. Cycle latency also includes the simulator round trip. Measurements include the first tick and do not measure physical actuator response. The runs took place at different times on the same workstation.'])
    (after/'performance.md').write_text('\n'.join(body)+'\n',encoding='utf8')


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('before',type=Path)
    p.add_argument('after',type=Path)
    p.add_argument('--full',action='store_true')
    compare(**vars(p.parse_args()))
