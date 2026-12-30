"""Offline scoring for paired closed-loop swims. Never imported by control."""
import argparse
from collections import Counter
import json
import re
from pathlib import Path
import numpy as np
from binocular import Rig
from tracker_control import CONTROL_BUDGET_MS
from score_coral import labels
from score_interception import direction


TIMED = ('fixed','pulse','medium','mediumslow')


def first_touches(text):
    touches = {}
    ack = None
    for line in text.splitlines():
        if 'CORAL_SCORE ' in line:
            ack = int(line.split('CORAL_SCORE ')[1].split()[0])
        if 'MULTI_TOUCH ' in line and ack is not None:
            touches.setdefault(ack,float(line.split('MULTI_TOUCH ')[1].split()[0]))
    return touches


def timed_outcome(mode,rows,touches,size=None):
    """First physical hit only, including contacts during normal hit debounce."""
    minimum = mode=='pulse' if size is None else size=='minimum'
    goal = 20. if minimum else 31.25
    period = 3.2 if mode=='mediumslow' else 2.4
    for i,row in enumerate(rows):
        if row['ack'] not in touches:
            continue
        radius = touches[row['ack']]
        if not 19.999<=radius<=42.501:
            raise ValueError('Invalid impact radius')
        error = abs(radius-goal)
        phase = np.arcsin(np.clip((radius-31.25)/11.25,-1.,1.))
        dt = abs(phase+(np.pi/2 if minimum else 0.))*period/(2*np.pi)
        # Only allow logging/scale roundoff. A one-frame slip at the minimum
        # differs by more than 0.006 cm even for the slower pulse.
        hit = size=='any' or error<=.001
        return dict(touched=1,timed=int(hit),near_time=int(not hit and dt<=.0501),
                    touch_radius_cm=radius,touch_tick=i+1)
    return dict(touched=0,timed=0,near_time=0,touch_radius_cm=None,touch_tick=None)


def verify_motion(mode, positions, radii=None, offset=0.):
    """Audit centimetre positions from UE independently of controller output."""
    if len(positions)<3 or not np.isfinite(positions).all():
        raise ValueError('Missing target samples')
    if mode in TIMED:
        if radii is None or len(radii)!=len(positions):
            raise ValueError('Missing radius observations')
        np.testing.assert_allclose(np.ptp(positions,axis=0),0.,atol=.001)
        np.testing.assert_allclose(np.abs(positions-[0.,0.,450.]),np.tile([700.,80.,55.],(len(positions),1)),atol=.001)
        t = (np.arange(len(radii))+1)*.05+offset
        expected = 31.25+(0. if mode=='fixed' else 11.25)*np.sin(2*np.pi*t/(3.2 if mode=='mediumslow' else 2.4))
        np.testing.assert_allclose(radii,expected,atol=.01)
        return
    if np.ptp(positions,axis=0).max()<.01:
        raise ValueError('Static target in moving trial')
    if mode=='wander':
        return
    x,y,z = positions.T
    np.testing.assert_allclose(x,700.,atol=.01)
    z = z-450.
    if mode=='rectangle':
        distance = np.maximum(np.abs(y)/120.,np.abs(z)/95.)
        np.testing.assert_allclose(distance,1.,atol=.001)
    elif mode=='zigzag':
        # The first sample can lag reset by a fraction of a tick.
        t = np.arange(len(y))*.05+abs(y[0])/96.
        def triangle(cycles):
            return 1.-4.*np.abs(cycles%1.-.5)
        np.testing.assert_allclose(np.abs(y),120.*np.abs(triangle(t/5.+.25)),atol=.05)
        np.testing.assert_allclose(z,95.*triangle(t/10.+.5),atol=.05)
    else:
        np.testing.assert_allclose(np.hypot(y,z),95.,atol=.01)
        omega = np.abs(np.diff(np.unwrap(np.arctan2(y,z))))/.05
        # Average angular speed on each observed interval. The first
        # observation may occur a physics step after reset.
        t = (np.arange(len(omega))+.5)*.05
        slope = dict(loop=0,accelerate=1,decelerate=-1)[mode]
        # Escape extends some episodes beyond the 215-tick ramp.
        # Unreal maintains the terminal velocity beyond this point.
        expected = (2*np.pi/7.5)*(1+slope*.75*(2*np.minimum(t,10.75)/10.75-1))
        np.testing.assert_allclose(omega,expected,atol=.015)


def impact_log(folder):
    """Match events between a command's observation and the next observation."""
    by_ack = {}
    ack = None
    for line in next(folder.glob("worker-*.log")).read_text(errors="replace").splitlines():
        if "CORAL_SCORE " in line:
            ack = int(line.split("CORAL_SCORE ")[1].split()[0])
        if "COLONY_IMPACT " in line:
            event = re.search(r"COLONY_IMPACT (\d+) (goal|obstacle) ",line)
            if event is None or ack is None:
                raise ValueError("Unattributed impact")
            by_ack.setdefault(ack, []).append((int(event[1]),event[2]))
    return by_ack


def impacts(data, by_ack):
    events = []
    for row in data["diagnostic"]:
        for count, kind in by_ack.get(row["ack"],[]):
            events.append(kind)
            if count != len(events):
                raise ValueError(f"Unexpected impact index at {row['ack']}")
        if len(events) != row["contacts_after"]:
            raise ValueError(f"Impact and observation disagree at {row['ack']}")
    if len(events) != data["contacts"]:
        raise ValueError("Incomplete impact log")
    return events


def returns(visible, correct):
    """After a live hit and >=6 lost frames, require two hits in three frames."""
    eligible = False
    missing = 0
    delays = []
    for i, ok in enumerate(visible):
        if not ok:
            missing += 1
            continue
        if eligible and missing >= 6:
            delays.append(None)
            start = i
            eligible = False
        missing = 0
        if correct[i]:
            if delays and delays[-1] is None and any(correct[max(start, i-2):i]):
                delays[-1] = i-start
            eligible = True
    return delays


def score(data, truth, by_ack):
    events = impacts(data, by_ack)
    obstacles = events.count('obstacle')
    rows = data['diagnostic']
    rig = Rig()
    counts = Counter()
    visible, correct = [], []
    for i, row in enumerate(rows):
        n,y,p = truth[row['ack']]
        ray = rig.camera(row['pose'],0).numpy().T@direction(np.radians([y,p]))
        inside = ray[0]*123.5 > max(abs(ray[1:]))*rig.focal
        v = bool(inside and n <= 256)
        pixel = row['observed'] if i < 40 else row['confirmed']
        cosine = -1.
        if pixel is not None:
            estimate = np.r_[1.,(np.asarray(pixel)-127.5)*[1.,-1.]/rig.focal]
            cosine = estimate@ray/np.linalg.norm(estimate)
        hit = bool(v and cosine >= np.cos(np.radians(8)))
        visible.append(v)
        correct.append(hit)
        counts.update(dict(visible=int(v), correct=int(hit),
                           strict=int(v and cosine >= np.cos(np.radians(4))),
                           partial=int(v and n>0), partial_hit=int(hit and n>0),
                           heavy=int(inside and 256<n<512), full=int(n==512),
                           false_lock=int(n==512 and pixel is not None),
                           wrong=int(pixel is not None and cosine<np.cos(np.radians(8))),
                           fallback=int(row['tracking']['reason']=='abstain'),
                           gaps=int(row['tracking'].get('gap',False))))
    return dict(seed=data['seed'], arrival=int(data['arrival']), contacts=obstacles,
                goal_hits=events.count('goal'), raw_hits=data['contacts'],
                contact=int(obstacles>0), clean=int(data['arrival'] and not obstacles),
                ticks=len(rows), acquisition=correct.index(True) if any(correct) else None,
                delays=returns(visible,correct), **counts)


def summarize(records, rows, budget=CONTROL_BUDGET_MS):
    sums = {k:sum(r[k] for r in records) for k in records[0]
            if k not in ('seed','delays','acquisition','touch_radius_cm','touch_tick')}
    def median(values):
        return float(np.median(values)) if values else None
    times = {k:np.array([r[k] if k in r else r['tracking'][k] for r in rows])
             for k in ('control_ms','cycle_ms','recognition_ms','odometry_ms','mapping_ms','planning_ms')}
    acquired = [r['acquisition'] for r in records if r['acquisition'] is not None]
    delays = [t for r in records for t in r['delays']]
    recovered = [t for t in delays if t is not None]
    cadence = {}
    mask = np.concatenate([np.arange(r['ticks'])%3==0 for r in records])
    for key,select in [('stereo',mask), ('other',~mask)]:
        ms = times['control_ms'][select]
        if len(ms):
            cadence[key] = dict(ticks=len(ms),over51=int((ms>51).sum()),over_budget=int((ms>budget).sum()),
                                median=float(np.median(ms)),p95=float(np.percentile(ms,95)))
    if 'wait_ms' in rows[0]['tracking']:
        times['wait_ms'] = np.array([r['tracking']['wait_ms'] for r in rows])
    return dict(**sums, cadence=cadence, swims=len(records),acquired=len(acquired), acquisition_ticks=median(acquired),
                intercept_ticks=median([r.get('touch_tick',r['ticks']) for r in records if r['arrival']]),
                recovered=len(recovered), missed=len(delays)-len(recovered), recovery_ticks=median(recovered),
                over51=int((times['control_ms']>51).sum()),over_budget=int((times['control_ms']>budget).sum()), steps_s=1000/times['cycle_ms'].mean(),
                source=dict(Counter(r['tracking']['source'] for r in rows)),
                timing={k:np.percentile(t,[50,95,99]).tolist() for k,t in times.items()})


def compare(results,budget=CONTROL_BUDGET_MS):
    a,b = results['current'], results['temporal']
    d = np.array([r['clean'] for r in b['records']])-np.array([r['clean'] for r in a['records']])
    boot = np.random.default_rng(451).choice(d,(20000,len(d))).mean(1)
    low,high = np.percentile(boot,[2.5,97.5])
    x,y = a['all'],b['all']
    checks = dict(clean=bool(low>0),contact=y['contact']<=x['contact'],
                  hidden=bool(x['full'] and y['full'] and y['false_lock']*x['full']<=x['false_lock']*y['full']),
                  latency=bool(y['timing']['control_ms'][1]<=budget))
    return dict(wins=int((d>0).sum()), losses=int((d<0).sum()), ties=int((d==0).sum()),
                difference=float(d.mean()),interval=[low,high],checks=checks)


def report(folder,budget=CONTROL_BUDGET_MS):
    if not 0<budget<10000:
        raise ValueError('Invalid control budget')
    cfg = json.loads((folder/'trial.json').read_text())
    multi = cfg.get('multi_reef',False)
    if multi:
        from directional_reefs import verify_multi
        layouts = verify_multi(folder,cfg['seeds'])
        text = next(folder.glob("worker-*.log")).read_text(errors="replace")
        steps = {int(a):[float(x),float(tx),float(ty),float(tz)]
                 for a,x,tx,ty,tz in re.findall(r'MULTI_STEP (\d+) ([-.\d]+) ([-.\d]+) ([-.\d]+) ([-.\d]+)',text)}
        paths = {}
        touches = first_touches(text)
        mode = cfg.get('target_path','wander')
        sizes = {int(a):float(r) for a,r in re.findall(r'MULTI_RADIUS (\d+) ([.\d]+)',text)}
        if 'target_path' in cfg:
            modes = [(int(k),m) for k,m in re.findall(r'MULTI_PATH (\d+) (\w+)',text) if int(k) in cfg['seeds']]
            if Counter(modes)!=Counter({(s,cfg['target_path']):len(cfg['arms']) for s in cfg['seeds']}):
                raise ValueError('Mismatched target paths')
    elif cfg.get('directional'):
        from directional_reefs import verify
        verify(folder,cfg['seeds'],8 if cfg.get('eight_routes') else 4)
    truth = labels(folder)
    by_ack = impact_log(folder)
    # Evaluation sends a final zero-action exchange to request worker exit.
    # Exclude only hits on that command after the last recorded outcome.
    if multi:
        last = max(json.loads(path.read_text())['diagnostic'][-1]['ack']
                   for path in folder.glob('gaze-*.json'))
        if max(steps)==last+4 and last+2 in by_ack:
            print('Shutdown exchange impacts',last+2,by_ack.pop(last+2))
    result = dict(budget_ms=budget, original_budget_ms=cfg['budget_ms'])
    seeds = cfg['seeds']
    if len(set(seeds)) != len(seeds):
        raise ValueError('Repeated reef seed')
    for arm in cfg['arms']:
        records, logs = [], []
        for i,seed in enumerate(seeds):
            data = json.loads((folder/f'gaze-{i}-{arm}.json').read_text())
            if 'beacons' in cfg and data['beacon']!=cfg['beacons'][i]:
                raise ValueError('Mismatched beacon')
            if data['seed']!=seed:
                raise ValueError('Unpaired reefs')
            timed = multi and mode in TIMED
            if timed:
                if data['arrival'] is not None or len(data['diagnostic'])!=215:
                    raise ValueError('Timed trial requires a complete proximity-independent recording')
                size = 'any' if cfg.get('objective')=='touch' else cfg.get('size')
                outcome = timed_outcome(mode,data['diagnostic'],touches,size)
                data['arrival'] = bool(outcome['timed'])
            item = score(data,truth,by_ack)
            if timed:
                if item['goal_hits'] and not outcome['touched']:
                    raise ValueError('Goal impact missing first touch telemetry')
                item.update(outcome)
            if multi:
                rows = data['diagnostic']
                mask,depth,_,code = layouts[seed]
                if code!=data['beacon']:
                    raise ValueError('Worker target code mismatch')
                track = np.asarray([steps[r['ack']] for r in rows])
                radii = [sizes[r['ack']] for r in rows] if sizes else None
                verify_motion(cfg.get('target_path','wander'),track[:,1:],radii,cfg.get('pulse_offset',0.))
                if seed in paths:
                    n = min(len(paths[seed]),len(track))
                    np.testing.assert_allclose(paths[seed][:n],track[:n,1:],atol=.1,rtol=0)
                paths[seed] = track[:,1:]
                choice = rows[0]['direction']
                item.update(route_correct=int(bool(mask&(1<<choice))),
                            passed=int(track[:,0].max()>depth*100+40),
                            depth_error=abs(rows[0]['passage_range']-depth))
            elif arm=='directional':
                decision = data['diagnostic'][0]['direction']
                item['route_correct'] = int(decision == seed%(8 if cfg.get('eight_routes') else 4))
            records.append(item)
            logs.append(data['diagnostic'])
        result[arm] = dict(records=records)
        groups = ('up','dive','left','right') if cfg.get('directional') else ('small','gap','fork')
        if cfg.get('eight_routes'):
            from directional_reefs import NAMES
            groups = NAMES
        if multi:
            groups = ('sphere','torus')
        for j,label in enumerate((*groups,'all')):
            if multi:
                ids = [i for i,b in enumerate(cfg['beacons']) if label=='all' or int(b==193)==j]
            else:
                ids = [i for i,s in enumerate(seeds) if label=='all' or s%len(groups)==j]
            if ids:
                result[arm][label] = summarize([records[i] for i in ids],
                                                [r for i in ids for r in logs[i]],budget)
        print(arm,result[arm]['all'])
    if sum(a['all']['raw_hits'] for a in (result[k] for k in cfg['arms'])) != sum(map(len,by_ack.values())):
        raise ValueError('Unmatched impact outside recorded steps')
    if 'directional' in result:
        result['paired'] = compare(dict(current=result['current'],temporal=result['directional']),budget)
        print(result['paired'])
    if {'current','temporal'} <= set(result):
        result['paired'] = compare(result,budget)
        print(result['paired'])
    name = 'score.json' if budget==cfg['budget_ms'] else f'score-{budget}ms.json'
    (folder/name).write_text(json.dumps(result,indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('--budget',type=int,default=CONTROL_BUDGET_MS)
    report(**vars(parser.parse_args()))
