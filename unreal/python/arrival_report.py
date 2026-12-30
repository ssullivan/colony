"""Aggregate matched first-touch timing and vision tests from Unreal worker logs."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import numpy as np

from arrival import PARENTS
from control_budget import control_timing
from propulsion_report import score


def objective(row):
    if 'timed' in row:
        return 'pulsating','timed'
    if 'marked' in row:
        return 'rotating','marked'
    return 'moving','touched'


def phase_error(row):
    # Both pulse tasks here have a 2.4 s period. There are two valid
    # medium-size crossings per cycle and one minimum.
    radius = row['touch_radius_cm']
    if radius is None:
        return None
    angle = np.arcsin(np.clip((radius-31.25)/11.25,-1.,1.))
    if row['path']=='pulse':
        angle += np.pi/2
    return float(abs(angle)*2400/(2*np.pi))


def summarize(rows):
    times = np.concatenate([r['latency'] for r in rows])
    out = dict(swims=len(rows),success=sum(r['success'] for r in rows),
               touched=sum(r['touched'] for r in rows),
               obstacle_swims=sum(r['obstacles']>0 for r in rows),
               full_obstacle_swims=sum(r['all_obstacles']>0 for r in rows),
               decisions=len(times),arrival_ticks=sum(r['arrival_ticks'] for r in rows),
               **control_timing(times),over80_pct=float(100*np.mean(times>80)))
    if all('vision' in r for r in rows):
        optics = [r['vision'] for r in rows]
        for metric in ('full','pooled','fits','observations','range_count','radius_count'):
            out[metric] = sum(x[metric] for x in optics)
        if any(x.get('methods') for x in optics):
            for method in ('learned','geometric','coarse'):
                out[method] = sum(x['methods'].get(method,0) for x in optics)
        for metric in ('range','radius'):
            count = out[metric+'_count']
            if count:
                out[metric+'_mae_cm'] = sum(x[metric+'_error_cm'] for x in optics)/count
        locks = [x['lock_s'] for x in optics if x['lock_s'] is not None]
        out['locked'] = len(locks)
        out['median_lock_s'] = float(np.median(locks)) if locks else None
    if all('marked_by_215' in r for r in rows):
        out['marked_by_215'] = sum(r['marked_by_215'] for r in rows)
        out['touched_by_215'] = sum(r['touched_by_215'] for r in rows)
    if all('patch_errors' in r for r in rows):
        for key in ('fit','fallback','all'):
            values = [v for r in rows for mode,angles in r['patch_errors'].items()
                      if mode==key or key=='all' for v in angles]
            out[key+'_patch_fixes'] = len(values)
            if values:
                out[key+'_median_patch_deg'] = float(np.median(values))
                out[key+'_within_patch'] = int((np.asarray(values)<=180/7).sum())
        times_to_touch = [r['first_s'] for r in rows if r['touched']]
        if times_to_touch:
            out['median_first_s'] = float(np.median(times_to_touch))
    if any('guided_at_touch' in r for r in rows):
        out['guided_at_touch'] = sum(r.get('guided_at_touch',False) for r in rows)
        for key in ('last_fix_s','last_guidance_s','forecast_error_deg'):
            values = [r[key] for r in rows if key in r]
            if values:
                out['median_'+key] = float(np.median(values))
    for key in ('error_deg','phase_error_ms'):
        values = [r[key] for r in rows if r.get(key) is not None]
        if values:
            out['mean_'+key] = float(np.mean(values))
    return out


def compare(roots,replace_pulses=None):
    pairs = {}
    signature = None
    replacements = replace_pulses or []
    replaced = set()
    for root in roots+replacements:
        spec = json.loads((root/'experiment.json').read_text())
        candidate = 'H' if 'hybrid_world' in spec else 'V' if 'boundary' in spec else 'T'
        keys = (*PARENTS,'boundary' if candidate in 'VH' else 'arrival','strategic','gap_only','vision','control_priority')
        check = [candidate,spec.get('boundary_world'),spec.get('hybrid_world'),spec.get('hybrid_hash')]
        check.extend(spec[k] for k in keys)
        if signature is not None and check!=signature:
            raise ValueError('Controller or sensor settings changed between panels')
        signature = check
        control = 'V' if candidate=='H' else 'M' if spec['rotating'] else 'D'
        if spec['order']!=[control+candidate,candidate+control]:
            raise ValueError('Expected alternating paired adaptive trials')
        if root in replacements and not spec.get('pulse_only'):
            raise ValueError('Replacement must be a pulse-only block')
        report = score(root)
        (root/'report.json').write_text(json.dumps(report,indent=2,allow_nan=False))
        environment = 'reef' if spec['coral'] else 'open'
        for row in report['trials']:
            kind,metric = objective(row)
            seed,arm = row['seed'],row['arm']
            tag = 'candidate' if arm==candidate else 'current'
            pair = pairs.setdefault((environment,seed),{})
            if tag in pair:
                prev = pair[tag]
                key = (environment,seed,tag)
                if (root not in replacements or key in replaced or kind!='pulsating' or prev['path']!=row['path']
                        or prev['shape']!=row['shape']):
                    raise ValueError('Repeated trial in the aggregate')
                replaced.add(key)
            trace = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
            if row['first_s'] is not None:
                trace = trace[:round(row['first_s']/.05)]
            row.update(group=kind,source=root.name,success=row[metric],
                       arrival_ticks=sum('arrival' in x['prediction'] for x in trace),
                       latency=[x['control_ms'] for x in trace])
            if kind=='pulsating':
                row['phase_error_ms'] = phase_error(row)
                row['fallback_ticks'] = sum(x['prediction'].get('clock_source')=='tracker'
                                            and 'arrival' in x['prediction'] for x in trace)
            pair[tag] = row
    groups = defaultdict(list)
    for (environment,_),pair in pairs.items():
        if set(pair)!={'candidate','current'}:
            raise ValueError('Missing arm in a matched pair')
        kind = pair['current']['group']
        for key in ('overall',kind,environment+'/'+kind):
            groups[key].append(pair)
    summary = {}
    for key,group in groups.items():
        diff = [p['candidate']['success']-p['current']['success'] for p in group]
        summary[key] = dict(gained=diff.count(1),lost=diff.count(-1),
                            current=summarize([p['current'] for p in group]),
                            candidate=summarize([p['candidate'] for p in group]))
    for pair in pairs.values():
        for row in pair.values():
            del row['latency']
    return dict(summary=summary,pairs=list(pairs.values()))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('roots',nargs='+',type=Path)
    p.add_argument('--replace-pulses',nargs='+',type=Path,help='Use the corrected runs for the same pulse seeds')
    args = p.parse_args()
    data = compare(args.roots,args.replace_pulses)
    args.out.write_text(json.dumps(data,indent=2,allow_nan=False))
    for kind,v in data['summary'].items():
        print(kind,v['gained'],v['lost'])
        for arm in ('current','candidate'):
            print(arm,{k:(round(z,2) if z is not None else None) for k,z in v[arm].items()})
