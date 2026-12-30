"""Summarize short paired online trials and distinguish goal contacts from obstacles."""
import argparse
import json
from pathlib import Path
import re
import statistics

def summarize(folder):
    metrics = [json.loads(s) for s in (folder/'metrics.jsonl').read_text().splitlines()]
    log = sorted(folder.glob('worker-*.log'))[0].read_text(errors='replace')
    impacts = re.split('SCHOOL_TARGET seed=',log)[1:]
    out = dict(folder=str(folder),vision=json.loads((folder/'vision.json').read_text()),
               training_seeds=metrics[0]['seeds'],rate=metrics[-1]['rate'],
               updates=metrics[-1]['updates']-metrics[0]['updates'],
               planner_ms=statistics.median(r['planner_ms'] for r in metrics))
    episodes = []
    for budget in ('wall','latest'):
        path = folder/(budget+'-probe.json')
        if not path.exists():
            continue
        report = json.loads(path.read_text())
        rows = []
        for i,trial in enumerate(report['results']):
            trace = json.loads((folder/f'{budget}-{i}.json').read_text())
            diag = trace['diagnostic']
            rows.append(dict(seed=trial['seed'],ticks=trial['ticks'],arrival=trial['arrival'],
                hits=trial['hits'],first_detection_ms=next((j*50 for j,r in enumerate(diag)
                    if r['observed'] is not None),None),
                first_confirmation_after_40=next((j for j,r in enumerate(diag)
                    if j>=40 and r.get('confirmed') is not None),None),
                over_51_ms=sum(r['control_ms']>51 for r in diag),
                control_p95_ms=statistics.quantiles([r['control_ms'] for r in diag],n=100,method='inclusive')[94] if len(diag)>1 else diag[0]['control_ms'],
                control_ms=statistics.median(r['control_ms'] for r in diag)))
        episodes.extend(rows)
        out[budget]=dict(frames=report['frames'],seconds=report['elapsed'],results=rows,
                         updates=metrics[report['frames']-1]['updates']-metrics[0]['updates'])
    if len(impacts)<len(episodes):
        raise ValueError("Missing worker episodes")
    for row,block in zip(episodes,impacts[-len(episodes):]):
        assert int(block.split()[0])==row['seed']
        events=re.findall(r'COLONY_IMPACT \d+ (goal|obstacle)',block)
        # School issues one extra neutral exchange to stop the worker. A goal
        # contact there is outside the final trial's published hit count.
        if len(events)<row['hits'] or (len(events)>row['hits'] and row is not episodes[-1]):
            raise ValueError("Impact counts disagree with the recorded episode")
        row['after_episode']=events[row['hits']:]
        row['obstacles']=events[:row['hits']].count('obstacle')
    return out


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('logs',type=Path,nargs='+')
    p.add_argument('--output',type=Path,default=Path('Local/retina-study.json'))
    args = p.parse_args()
    records = {}
    for log in args.logs:
        if not log.stat().st_size:
            continue
        folder = Path(log.read_text(encoding='utf-8-sig').splitlines()[0])
        result = summarize(folder)
        records[log.stem] = result
        print(log.stem, round(result['rate'],2),round(result['planner_ms'],2),
              [(v['frames'],v['updates'],round(v['seconds'],2),[(r['arrival'],r['ticks'],r['obstacles'],r['first_detection_ms'],r['first_confirmation_after_40'],round(r['control_ms'],1)) for r in v['results']])
               for k,v in result.items() if k in ('wall','latest')])
    args.output.write_text(json.dumps(records,indent=2))
