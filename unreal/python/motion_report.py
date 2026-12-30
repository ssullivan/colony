"""Combine scored multi-opening trials on identical reefs and checkpoints."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import json
from pathlib import Path
import re
import numpy as np


def collect(folders):
    series = {}
    identity = None
    for folder in folders:
        trial = json.loads((folder/'trial.json').read_text())
        result = json.loads((folder/'score.json').read_text())
        name = trial.get('target_path','wander')
        if not trial.get('multi_reef') or name in series:
            raise ValueError('Expected one multi-opening trial per motion profile')
        log = next(folder.glob('worker-*.log')).read_text(errors='replace')
        layouts = re.findall(r'MULTI_LAYOUT (\d+ \d+ [\d.]+ [\d.]+ \d+)',log)
        signature = [trial[k] for k in ('seeds','beacons','route_hash','baseline_route_hash',
                                         'vision','tracker','budget_ms','order')]
        signature += [sorted(layouts),sorted(h for p,h in trial['files'].items() if p.endswith('latest.pt'))]
        if identity is not None and signature!=identity:
            raise ValueError('Reef layouts, targets or policies differ between trials')
        identity = signature
        xyz = {int(a):[float(x),float(y),float(z)] for a,x,y,z in re.findall(
            r'MULTI_STEP (\d+) [-.\d]+ ([-.\d]+) ([-.\d]+) ([-.\d]+)',log)}
        entry = dict(folder=str(folder),arms={},paired=result['paired'])
        sizes = {int(a):float(r) for a,r in re.findall(r'MULTI_RADIUS (\d+) ([.\d]+)',log)}
        longest = []
        for arm in ('current','directional'):
            group = result[arm]
            stats = group['all']
            times = []
            for i,seed in enumerate(trial['seeds']):
                rows = json.loads((folder/f'gaze-{i}-{arm}.json').read_text())['diagnostic']
                times.extend(r['control_ms'] for r in rows)
                if len(rows)>len(longest):
                    longest = [xyz[r['ack']] for r in rows]
                    entry['radius'] = [sizes[r['ack']] for r in rows] if sizes else []
            entry['arms'][arm] = dict(stats=stats,times=times,
                successes=[r['clean'] for r in group['records']],
                sphere=group['sphere']['arrival'],torus=group['torus']['arrival'])
        entry['xyz'] = np.array(longest)
        series[name] = entry
    return series


def graphic(xyz,radius):
    # Show the longest real trace from this profile. Dots mark one-second intervals.
    y,z = xyz[:,1:].T
    points = np.column_stack((85+.47*y,58-.47*(z-450.)))
    def poly(samples,color):
        coords = ' '.join(f'{a:.1f},{b:.1f}' for a,b in samples)
        return f'<polyline fill="none" stroke="{color}" stroke-width="2.4" points="{coords}"/>'
    dots = ''.join(f'<circle r="3" cx="{a:.1f}" cy="{b:.1f}" fill="#ffbd78"/>' for a,b in points[::20])
    speed = np.linalg.norm(np.diff(xyz,axis=0),axis=1)/5.
    samples = [(10+i*.7,164-v*24) for i,v in enumerate(speed)]
    if radius:
        samples = [(10+i*.7,164-v) for i,v in enumerate(radius)]
        dots = ''.join(f'<circle r="{r*.47}" cx="85" cy="58" fill="none" stroke="#6ee7da"/>'
                       for r in sorted(set([min(radius),max(radius)])))
    return ('<svg viewBox="0 0 170 174" width="170" role="img" aria-label="Target path and speed">'
            '<path d="M5 58H165 M85 4V112 M10 164H161" stroke="#315262"/>'
            +poly(points,'#6ee7da')+dots+poly(samples,'#ffbd78')+'</svg>')


def render(series,output):
    names = {'wander':'Wandering','loop':'Loop','accelerate':'Slow to fast',
             'decelerate':'Fast to slow','rectangle':'Rectangle','zigzag':'Zigzag','fixed':'Fixed size','pulse':'Minimum · 2.4 s','medium':'Medium · 2.4 s','mediumslow':'Medium · 3.2 s'}
    parts = ['''<!doctype html><html lang="en"><meta charset="utf-8">
<title>Colony | Moving targets</title>
<style>body{background:#0b1c28;color:#f0f7f9;font:16px/1.5 system-ui;max-width:1060px;margin:4% auto;padding:1rem}
h1{font-size:2.25rem;margin:.4em 0}h2,small{color:#6ee7da}p{color:#bed0da}
table{width:100%;border-collapse:collapse;text-align:right}td,th{padding:12px;border-bottom:1px solid #315262}
td:first-child,th:first-child{text-align:left}section{display:flex;flex-wrap:wrap;gap:12px}
article{padding:12px;background:#102c3e;border-radius:10px;text-align:center}b{color:#ffbd78}</style>
<small>COLONY &nbsp; / &nbsp; STEREO NAVIGATION</small><h1>Moving targets on multi-opening reefs</h1>
<p>Each cell shows previous → new fish. Both checkpoints swim the same reefs with identical target motion.
Moving goals require getting within 60 cm of the center. Stationary goals require a physical first touch
at the specified size. The fixed control accepts any first touch. The touch column includes mistimed touches. Coral counts swims with obstacle contact.</p>
<table><tr><th>Path</th><th>Ridge cleared</th><th>Touches</th><th>Success</th><th>Sphere</th><th>Torus</th><th>Coral</th><th>Control p95</th></tr>''']
    cards = []
    for name,entry in series.items():
        rows = []
        for arm in entry['arms'].values():
            s = arm['stats']
            rows.append([s['passed'],s.get('touched','–'),s['arrival'],arm['sphere'],arm['torus'],s['contact'],
                         f"{s['timing']['control_ms'][1]:.1f} ms"])
        parts.append(f"<tr><td>{names[name]} · {s['swims']} pairs</td>"+
                     ''.join(f'<td>{a} → <strong>{b}</strong></td>' for a,b in zip(*rows))+'</tr>')
        cards.append(f'<article>{names[name]}<br>'+graphic(entry['xyz'],entry['radius'])+'</article>')
    parts.append('''</table><h2>Recorded motion</h2><p>Each plot shows the longest observed swim in that condition.
The upper trace shows lateral position and depth, with dots one second apart.
The lower trace shows 3D speed over time on a common scale from 0 to 2 m/s.
Stationary trials show the outer radius range and a radius trace from 0 to 48 cm.</p><section>''')
    parts.extend(cards)
    parts.append('</section><h2>Paired outcomes</h2>')
    for title,group in [('Wandering',[v for k,v in series.items() if k=='wander']),
                        ('Structured',[v for k,v in series.items() if k not in ('wander','fixed','pulse','medium','mediumslow')]),
                        ('Fixed',[v for k,v in series.items() if k=='fixed']),
                        ('Minimum',[v for k,v in series.items() if k=='pulse']),
                        ('Medium',[v for k,v in series.items() if k in ('medium','mediumslow')])]:
        if not group:
            continue
        delta = np.array([np.subtract(e['arms']['directional']['successes'],
                                      e['arms']['current']['successes']) for e in group])
        parts.append(f'<p><b>{title}</b> · Clean successes gained on {(delta>0).sum()} swims and lost on {(delta<0).sum()}. '
                     f'{(delta==0).sum()} ties. Net change by reef in seed order {delta.sum(0).tolist()}.</p>')
        for key in ('current','directional'):
            arms = [e['arms'][key] for e in group]
            times = np.concatenate([a['times'] for a in arms])
            counts = [sum(a['stats'][k] for a in arms) for k in ('arrival','clean','passed','swims','contact','contacts')]
            print(title,key,counts,'p95',round(np.percentile(times,95),2),f'over{CONTROL_BUDGET_MS}',int((times>CONTROL_BUDGET_MS).sum()),len(times))
    parts.append(f'<p>Reefs repeat across profiles. The {CONTROL_BUDGET_MS} ms control budget excludes simulator exchange. '
                 'Shape assignments are fixed by reef, so differences by shape can also reflect reef difficulty.</p></html>')
    output.write_text('\n'.join(parts),encoding='utf8')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('folders',type=Path,nargs='+')
    args = parser.parse_args()
    render(collect(args.folders),args.output)
