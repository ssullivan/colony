"""Offline-only paired trial report. No ground truth is exposed to the fish."""
from control_budget import CONTROL_BUDGET_MS,control_timing
import argparse
import json
from pathlib import Path

import numpy as np


def contact_delta(trial,record):
    """Seconds relative to the closest matching size, using observed impact radius."""
    if record['touch_tick'] is None:
        return None
    period = 3.2 if trial['path']=='mediumslow' else 2.4
    phase = np.arcsin(np.clip((record['touch_radius_cm']-31.25)/11.25,-1.,1.))
    reference = (record['touch_tick']+1.5)*.05+trial['offset']
    times = np.array([phase,np.pi-phase])*period/(2*np.pi)
    t = reference+((times-reference+period/2)%period-period/2)
    touch = t[np.argmin(abs(t-reference))]
    minimum = trial['path']=='pulse'
    stride = period if minimum else period/2
    return float((touch-(period*.75 if minimum else 0.)+stride/2)%stride-stride/2)


def aggregate(out,trials):
    report = {}
    for group in ('new','original'):
        for timed in (False,True):
            selected = [t for t in trials.values() if t['group']==group and t['timed']==timed]
            if not selected:
                continue
            key = group+('-timed' if timed else '-moving')
            report[key] = {}
            for arm in ('current','directional'):
                ms,cycle,contacts,sphere,torus,eligible = [],[],[],[],[],[]
                refresh = []
                stages = []
                for trial in selected:
                    for i,record in enumerate(trial[arm]):
                        directory = Path(trial['folder'])
                        rows = json.loads((directory/f'gaze-{i}-{arm}.json').read_text())['diagnostic']
                        ms.extend(r['control_ms'] for r in rows)
                        refresh.extend(i%3==0 for i in range(len(rows)))
                        stages.extend([r['tracking']['mapping_ms'],r['tracking']['odometry_ms'],r['planning_ms']] for r in rows)
                        cycle.extend(r['cycle_ms'] for r in rows)
                        if timed:
                            delta = contact_delta(trial,record)
                            if delta is not None:
                                contacts.append(delta)
                            end = record['touch_tick'] or len(rows)
                            eligible.append(any(r.get('prediction',{}).get('windows') for r in rows[:end]))
                        shape = torus if trial['beacons'][i]==193 else sphere
                        shape.append([record['arrival'],record.get('touched',0)])
                data = dict(**control_timing(ms),ms=np.percentile(ms,[50,95,99]).tolist(),over80=int((np.array(ms)>80).sum()),
                            ticks=len(ms),cycle_p95=float(np.percentile(cycle,95)),
                            sphere=[len(sphere),sum(x[0] for x in sphere),sum(x[1] for x in sphere)],
                            torus=[len(torus),sum(x[0] for x in torus),sum(x[1] for x in torus)])
                if timed:
                    error = np.array(contacts)
                    data.update(early=int((error<-.001).sum()),late=int((error>.001).sum()),
                                within_50=int((abs(error)<=.0501).sum()),
                                within_100=int((abs(error)<=.1001).sum()),
                                within_250=int((abs(error)<=.2501).sum()),
                                timed_actions=sum(eligible),
                                contact_mae=float(abs(error).mean()) if len(error) else None)
                for label,mask in [('refresh',np.array(refresh)),('other',~np.array(refresh))]:
                    times = np.array(ms)[mask]
                    data[label] = dict(n=len(times),**control_timing(times),over80=int((times>80).sum()),
                                       p95=float(np.percentile(times,95)),
                                       mapping_odometry_planning_ms=np.mean(np.array(stages)[mask],axis=0).tolist())
                report[key][arm] = data
    (out/'details.json').write_text(json.dumps(report,indent=2))
    return report


def report(out):
    result = json.loads((out/'results.json').read_text())
    trials = result['trials']
    detail = aggregate(out,trials)
    lines = ['# Interception comparison','','Each pair is previous → candidate. Each new reef is used once per task. The same two fish swap running order on alternating swims. The stationary trial uses the opposite shape on that reef.','','| Cohort | Pairs | Success | Passage | Obstacle swims | Touches | p95 control ms |','|---|---:|---:|---:|---:|---:|---:|']
    for key,stats in result['summary'].items():
        a,b = stats['current'],stats['directional']
        line = [key,str(a['n'])]+[f'{a[k]} → {b[k]}' for k in ('arrival','passed','contact','touched')]
        if 'moving' in key:
            line[-1] = '—'
        line += [' → '.join(f"{detail[key][arm]['ms'][1]:.1f}" for arm in ('current','directional'))]
        lines.append('| '+' | '.join(line)+' |')
    lines.extend(['','Success on moving targets requires arrival within 60 cm of center. On stationary pulses it requires a first physical touch at the requested size. Repeated touches are ignored. Timed tasks always run 215 actions. Control time excludes simulator exchange.','','| Reef block | Path | Phase offset s | Pairs | Success | Touches | Trial |','|---|---|---:|---:|---:|---:|---|'])
    for t in trials.values():
        a,b = t['current'],t['directional']
        cell = lambda k:f"{sum(r.get(k,0) for r in a)} → {sum(r.get(k,0) for r in b)}"
        lines.append('| '+' | '.join([t['group'],t['path'],str(t['offset']),str(len(a)),cell('arrival'),cell('touched') if t['timed'] else '—',Path(t['folder']).name])+' |')
    lines.extend(['','## Timing and uncertainty',''])
    for key,stats in result['summary'].items():
        lo,hi = stats['interval']
        lines.append(f"* {key} gained {stats['gained']} and lost {stats['lost']} clean successes. The paired bootstrap 95% interval is [{lo:.1%}, {hi:.1%}].")
        if 'timed' in key:
            for arm in ('current','directional'):
                v = detail[key][arm]
                lines.append(f"* {arm} had {v['early']} early and {v['late']} late first touches. Counts within 50, 100 and 250 ms were {v['within_50']}, {v['within_100']} and {v['within_250']}.")
    lines.append('\nEarly and late are measured relative to the closest matching phase. The strict score uses the logged radius within 0.001 cm. Approximate windows are diagnostics only. The bootstrap resamples paired reefs separately within each task. Small subgroups and a degenerate interval on all ties provide limited evidence.')
    lines.extend(['','## Control latency on new reefs','',
                  f'| Task | Fish | Overall p95 | Refresh p95 | Other p95 | Refresh / all actions over {CONTROL_BUDGET_MS} ms |',
                  '|---|---|---:|---:|---:|---:|'])
    for key,pair in detail.items():
        if not key.startswith('new-'):
            continue
        for arm,d in pair.items():
            lines.append(f"| {key} | {arm} | {d['ms'][1]:.1f} | {d['refresh']['p95']:.1f} | {d['other']['p95']:.1f} | {d['refresh']['over_budget']} / {d['over_budget']} |")
    lines.append('\nTimes in ms. Refresh is the stereo and map cadence every third action, starting at reset. The directional arm is the candidate. All trial controller computation ran on CPU. GPU rendering and simulator exchange are outside control time.')
    (out/'comparison.md').write_text('\n'.join(lines)+'\n',encoding='utf8')


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    report(**vars(parser.parse_args()))
