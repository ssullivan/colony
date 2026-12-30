"""Offline symptoms and causal selector replay. Ground truth only scores behavior."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import csv
import math
import json
from collections import Counter
from pathlib import Path
import numpy as np
from planner_selector import Selector
from report_cross import geometry
from train_physical_intercept import read_trial,episode
from audit_lead import sample


def recover(p):
    # In older predictive trials the accepted peak IDs weren't saved.
    # Use the logged confidence and ring decision only for unique matches.
    if 'observation' not in p or 'ring_pair' in p:
        return p
    pairs = []
    for l in p['peaks'][0]:
        for r in p['peaks'][1]:
            confidence = math.sqrt(l[3]*r[3])*math.exp(-abs(l[1]-r[1])/15.)
            if abs(confidence-p['confidence'])<1.e-7 and (l[4]+r[4]>1)==p['ring']:
                pairs.append((l,r))
    if len(pairs)!=1:
        return p
    l,r = pairs[0]
    return dict(p,ring_pair=[l[4],r[4]],shape_in_frame=all(
        min(x,y,255-x,255-y)>=radius for x,y,radius,*_ in (l,r)))


def replay(rows,ring):
    s = Selector()
    first = None
    wrong = switches = fixes = recovered = 0
    for i,r in enumerate(rows):
        p = recover(r['prediction'])
        fixes += int('observation' in p)
        recovered += int(p.get('ring_pair') is not None)
        old = s.replan
        chosen = s.step(p)
        switches += int(old!=chosen)
        if first is None and abs(s.score)>=3.:
            first = i
        wrong += int(i>=20 and chosen!=ring)
        if 'selection' in p:
            if chosen!=p['selection'] or abs(s.score-p['selection_score'])>1.e-6:
                raise ValueError('Replay disagrees with live selector')
    return dict(fixes=fixes,pairs=recovered,first_s=None if first is None else first*.05,
                switches=switches,wrong=wrong,frames=max(0,len(rows)-20),final=int(s.replan))


def miss(rows,truth,ring):
    near = int(np.argmin([geometry(t-f,ring,.425) for f,t in truth]))
    start = max(0,near-40)
    ps = [r['prediction'] for r in rows[start:near]]
    seen = [p for p in ps if 'observation' in p]
    plans = [(i+start,p) for i,p in enumerate(ps) if 'meeting_seconds' in p]
    out = dict(near=near,plans=len(plans),fixes_last=len(seen),
               wrong_shape=sum(p['ring']!=ring for p in seen),
               horizon=sum(p['meeting_seconds']>=2.45 for i,p in plans),
               aim_jumps=sum(np.linalg.norm(np.subtract(p['goal'],q['goal']))>.25
                             for (i,p),(j,q) in zip(plans,plans[1:]) if j==i+1))
    candidates = [(i,p) for i,p in plans if i+p['meeting_seconds']*20<=len(rows)]
    if not candidates:
        return dict(out,reason='no plan' if not plans else 'beyond episode')
    i,p = min(candidates,key=lambda v:abs(v[0]+v[1]['meeting_seconds']*20-near)+.2*abs(v[0]-near+15))
    eta = i+20*p['meeting_seconds']
    shift = truth[i,0]-rows[i]['viewpoint']['body']
    fish = shift+p['planned_fish']
    target = shift+p['planned_target']
    f,t = sample(truth,eta)
    axis = fish-truth[i,0]
    axis /= max(1.e-6,np.linalg.norm(axis))
    along = float((f-fish)@axis)
    lateral = np.linalg.norm(f-fish-along*axis)
    te = np.linalg.norm(t-target)
    radius_gap = geometry(target-fish,ring,.425)
    reason = ('target error','early' if along>0 else 'late','lateral')[int(np.argmax([te,abs(along),lateral]))]
    if len(seen)<10:
        reason='few fixes'
    elif radius_gap>.14:
        reason='reach'
    return dict(out,reason=reason,decision=i,along=along,lateral=lateral,
                target_error=te,fish_error=np.linalg.norm(f-fish),planned_gap=radius_gap)


def compare(root,rows,trajectories,result):
    # Resample unique trajectories as clusters. Repeated zigzags and their
    # arm pairs stay together. Report case-weighted differences in points.
    rng = np.random.default_rng(5219)
    ids = {k:i for i,k in enumerate(dict.fromkeys(trajectories.values()))}
    clusters = np.array([ids[k] for k in trajectories.values()])
    draws = rng.integers(0,len(ids),size=(30000,len(ids)))
    sizes = np.bincount(clusters)[draws].sum(1)
    hits = {(r['seed'],r['arm']):r['hit'] for r in rows}
    data = dict(paths=len(ids))
    for arm in ('timing','replan'):
        diff = np.array([hits[s,'adaptive']-hits[s,arm] for s in trajectories])
        totals = np.bincount(clusters,weights=diff)
        ci = np.percentile(100*totals[draws].sum(1)/sizes,[2.5,97.5])
        data[arm] = dict(points=float(100*diff.mean()),interval=ci.tolist())
    candidate = result['all']['adaptive']
    data['gates'] = dict(latency=candidate['p95_ms']<=CONTROL_BUDGET_MS,
                        gain=data['timing']['points']>=5,
                        confidence=data['timing']['interval'][0]>0,
                        subgroups=all(result[k]['adaptive']['hit']>=result[k]['timing']['hit']
                                      for k in ('loop_sphere','accelerate','sphere','torus')))
    for arm in ('timing','replan','adaptive'):
        ms = [t for r in rows if r['arm']==arm for t in r['control']]
        result['all'][arm].update(p50_ms=float(np.median(ms)),p99_ms=float(np.percentile(ms,99)))
    print(data)
    (root/'paired.json').write_text(json.dumps(data,indent=2))


def plot(records,out):
    # Per 250 ms bin. Plot accepted measurements separately from the choice
    # that persists through short gaps. Truncate each swim at first contact.
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="580" viewBox="0 0 960 580">',
           '<rect width="960" height="580" fill="#081721"/>',
           '<g font-family="Segoe UI, sans-serif" fill="#e8f2ff" font-size="15">',
           '<text x="55" y="38" font-size="24">Visual evidence and planner choice</text>']
    colors = ('#78b9ff','#ffca72','#5be8be')
    for j,label in enumerate(('Stereo confidence','Mean ring score','Fraction using replanning')):
        svg.append(f'<text x="{65+260*j}" y="71" fill="{colors[j]}">{label}</text>')
    for j,(shape,values) in enumerate(records.items()):
        y = 125+j*225
        name = 'Sphere' if not shape else 'Torus'
        svg.append(f'<text x="75" y="{y-15}" font-weight="bold">{name}</text>')
        for k in range(3):
            v = y+75*k
            svg.append(f'<path d="M75 {v}h840" stroke="#315367"/><text x="31" y="{v+5}">{1-k*.5:g}</text>')
        for k in range(11):
            svg.append(f'<text x="{75+78*k}" y="{y+171}">{k}</text>')
        for k,color in enumerate(colors):
            pts = []
            for i,group in enumerate(values):
                vals = [r[k] for r in group if r[k] is not None]
                if vals:
                    pts.append(f'{75+(i+.5)*840/43:.1f},{y+150*(1-np.mean(vals)):.1f}')
            points = ' '.join(pts)
            svg.append(f'<polyline points="{points}" stroke="{color}" fill="none" stroke-width="2.5"/>')
    svg.append('<text x="75" y="561">Simulated seconds from start. Each bin includes swims still in progress.</text></g></svg>')
    out.with_suffix('.svg').write_text(''.join(svg))


def review(roots,out):
    records = []
    bins = {shape:[[] for _ in range(43)] for shape in (0,193)}
    for root in roots:
        spec,table,events,log = read_trial(root)
        arms = ('timing','replan','adaptive') if spec.get('adaptive') else ('timing','replan')
        for seed,path,shape in spec['tasks']:
            for arm in arms:
                rows,truth,tick,_ = episode(root,seed,shape,arm,table,events,log)
                stats = replay(rows[:tick],bool(shape))
                selector = Selector()
                for i,row in enumerate(rows[:tick]):
                    p = recover(row['prediction'])
                    pair = p.get('ring_pair')
                    bins[shape][i//5].append((p.get('confidence') if pair else None,
                                               sum(pair)/2 if pair else None,selector.step(p)))
                symptoms = miss(rows,truth,bool(shape)) if not tick else dict(reason='touch')
                records.append(dict(trial=root.name,seed=seed,path=path,shape=shape,arm=arm,**stats,**symptoms))
    plot(bins,out)
    with out.open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=list(dict.fromkeys(k for r in records for k in r)))
        writer.writeheader()
        writer.writerows(records)
    for arm in sorted(set(r['arm'] for r in records)):
        group = [r for r in records if r['arm']==arm]
        print(arm,Counter(r['reason'] for r in group))
    for shape in (0,193):
        g = [r for r in records if r['shape']==shape]
        print(shape,len(g),'final matches',sum(r['final']==bool(shape) for r in g),
              'median first s',np.median([r['first_s'] for r in g if r['first_s'] is not None]),
              'switches',Counter(r['switches'] for r in g),
              {k:sum(r[k] for r in g) for k in ('pairs','fixes','wrong','frames')})


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('roots',nargs='+',type=Path)
    review(**vars(p.parse_args()))
