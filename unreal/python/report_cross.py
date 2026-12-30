"""Audit fixed-target 2 x 2 trials, classify misses and generate offline replays."""
from control_budget import control_timing
import argparse
import csv
import json
from collections import Counter
from pathlib import Path
import numpy as np

from train_physical_intercept import read_trial,episode

ARMS = 'ABCD'


def geometry(delta,ring,radius):
    axial,y,z = delta
    if ring:
        return np.hypot(axial,np.hypot(y,z)-.78*radius)-.22*radius
    return np.linalg.norm(delta)-radius


def forecast(r):
    p = r['prediction']
    return p.get('joint_tick',p.get('contact_tick'))


def diagnose(rows,truth,tick,ring):
    # These badges are observable symptoms, not causal adjudication. No label
    # enters the agent. Use the last second before closest surface approach.
    gaps = np.array([geometry(t-f,ring,.425) for f,t in truth])
    near = int(tick or np.argmin(gaps))
    end = max(1,near)
    span = range(max(0,end-20),end)
    usable = [i for i in span if forecast(rows[i]) is not None]
    out = dict(near=near,usable=len(usable),reason='touch' if tick else 'tracking',
               decision=max(0,end-15),eta_tick=None,fish_error=None,target_error=None,
               estimated_margin=None,lateral=None,longitudinal=None,arrival_offset=None)
    # Select a plan near the encounter whose intended time is actually observed.
    candidates = [i for i in usable if i+forecast(rows[i])<len(truth)]
    if not candidates:
        if not tick and len(usable)>=10:
            out['reason']='horizon'
        return out
    i = min(candidates,key=lambda j:abs(j+forecast(rows[j])-near)+.2*abs(j-(end-15)))
    r = rows[i]
    p = r['prediction']
    eta = i+forecast(r)
    translation = truth[i,0]-r['viewpoint']['body']
    fish = translation+p['planned_fish']
    target = translation+p['planned_target']
    err = truth[eta,0]-fish
    te = float(np.linalg.norm(target-truth[eta,1]))
    displacement = fish-truth[i,0]
    axis = displacement/max(1e-6,np.linalg.norm(displacement))
    along = float(err@axis)
    lateral = float(np.linalg.norm(err-along*axis))
    margin = float(geometry(target-fish,ring,.425))
    arrival = int(np.linalg.norm(truth[i:,0]-fish,axis=1).argmin())+i
    out.update(decision=i,eta_tick=eta,fish_error=float(np.linalg.norm(err)),target_error=te,
               estimated_margin=margin,lateral=lateral,longitudinal=along,arrival_offset=arrival-eta)
    if not tick and len(usable)>=10:
        # 14 cm approximates the hull half-length. A planned separation beyond
        # that is a reach warning, not proof that no feasible trajectory exists.
        if margin>.14:
            out['reason']='reach'
        elif max(te,abs(along),lateral)<.08:
            out['reason']='unresolved'
        else:
            out['reason'] = ('prediction','timing','steering')[int(np.argmax([te,abs(along),lateral]))]
    return out


def closest_eta(start,knots,goal):
    """Nearest planned pass to the steering aim, interpolated along each leg."""
    points = np.vstack((start,knots))
    d = np.diff(points,axis=0)
    v = goal-points[:-1]
    fraction = np.clip((v*d).sum(1)/np.maximum(1e-9,(d*d).sum(1)),0,1)
    leg = np.linalg.norm(v-d*fraction[:,None],axis=1).argmin()
    return round(float((leg+fraction[leg])*.25),3)


def replay(rows,truth,summary):
    frames = []
    def vector(x):
        return np.round(x,3).tolist()
    for i,r in enumerate(rows):
        p = r['prediction']
        packet = dict(u=vector([r['speed'],*r['command'],r['action'][0]]),
                      glide=r['glide'],confidence=round(p.get('confidence',0),3),
                      track='goal' in p,age=p.get('age'),h=forecast(r))
        if packet['h'] is not None:
            shift = truth[i,0]-r['viewpoint']['body']
            goal = np.asarray(p['goal'])
            current = np.asarray(p['position'])+np.asarray(p['velocity'])*p['age']
            packet.update(fish_eta=closest_eta(r['viewpoint']['body'],p['fish_knots'],goal),
                          target_eta=closest_eta(current,p['target_knots'],goal),
                          track_point=vector(shift+current))
            packet.update(f=vector(shift+p['fish_knots']),t=vector(shift+p['target_knots']),
                          fish=vector(shift+p['planned_fish']),target=vector(shift+p['planned_target']),
                          aim=vector(shift+p['goal']))
        frames.append(packet)
    return dict(**summary,actual=vector(truth),frames=frames)


def summarize(rows):
    result = {}
    for arm in ARMS:
        items = [r for r in rows if r['arm']==arm]
        times = [r['tick']*.05 for r in items if r['tick']]
        latency = [ms for r in items for ms in r['control']]
        result[arm] = dict(n=len(items),hits=len(times),reasons=dict(Counter(r['reason'] for r in items)),
                           median_seconds=round(float(np.median(times)),3) if times else None,
                           **control_timing(latency),
                           ticks=len(latency),over80=sum(x>80 for x in latency),
                           obstacles=sum(r['obstacles'] for r in items))
    return result


def report(root):
    spec,table,events,log = read_trial(root)
    if not spec.get('dynamics'):
        raise ValueError('Missing motor model')
    runs = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    tasks = spec['tasks']
    if len(runs)!=4*len(tasks):
        raise ValueError('Incomplete comparison')
    rows,clips = [],[]
    for index,(seed,path,shape) in enumerate(tasks):
        group = runs[4*index:4*index+4]
        if {r['arm'] for r in group}!=set(ARMS):
            raise ValueError('Incomplete quartet')
        reference = None
        for order,item in enumerate(group):
            a = item['arm']
            if (item['seed'],item['path'],item['shape'])!=(seed,path,shape):
                raise ValueError('Incorrect arm pairing')
            diag,truth,tick,obstacles = episode(root,seed,shape,a,table,events,log)
            if reference is None:
                reference = truth[:,1]
            if not np.allclose(reference,truth[:,1],atol=.001,rtol=0):
                raise ValueError('Different target trajectory')
            if any(d['glide'] and abs(d['action'][0])>1e-6 for d in diag):
                raise ValueError('Powered glide')
            active = [r for r in diag if forecast(r)]
            expected = 'contact_tick' if a in 'CD' else 'joint_tick'
            if not active or not all(expected in r['prediction'] for r in active):
                raise ValueError('Unexpected planner')
            row = dict(case=index+1,seed=seed,arm=a,order=order+1,path=path,
                       shape='torus' if shape else 'sphere',extra=index>=len(tasks)-spec['extra_loops'],
                       tick=tick,obstacles=obstacles,closest=item['closest'],
                       **diagnose(diag,truth,tick,shape==193))
            clips.append(replay(diag,truth,row))
            rows.append(dict(**row,control=[r['control_ms'] for r in diag[:tick]]))
    groups = dict(all=rows,balanced=[r for r in rows if not r['extra']],
                  loop_sphere=[r for r in rows if r['path']=='loop' and r['shape']=='sphere'])
    for key in ('path','shape'):
        for name in sorted({r[key] for r in rows}):
            groups[name]=[r for r in rows if r[key]==name]
    result = {k:summarize(v) for k,v in groups.items()}
    for k,v in result.items():
        print(k,[v[a]['hits'] for a in ARMS],'of',v['A']['n'])
    print(result['all'])
    (root/'summary.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    with (root/'cases.csv').open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=[k for k in rows[0] if k!='control'],extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)
    template = Path(__file__).with_name('interception_view.html').read_text(encoding='utf-8')
    (root/'replay.html').write_text(template.replace('/*RECORDINGS*/',json.dumps(clips,separators=(',',':'),allow_nan=False)),encoding='utf-8')


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    report(**vars(p.parse_args()))
