"""Offline scoring only. Use UE visibility and impact logs after the policy exits."""
import argparse
import json
import re
from pathlib import Path
import numpy as np
from score_coral import labels
from score_reacquire import trial

TASKS = ['small','gap','partial']


def score(folder):
    log = next(folder.glob('worker-*.log')).read_text(errors='replace')
    truth = labels(folder)
    episodes = {int(block.split()[0]):block for block in log.split('SCHOOL_TARGET seed=')[1:]}
    rows = []
    files = sorted(folder.glob("gaze-*-learned.json")) or sorted(folder.glob("latest-[0-9]*.json"))
    for path in files:
        data = json.loads(path.read_text())
        seed = data['seed']
        r = trial(data,truth)
        diag = data['diagnostic']
        impacts = re.findall(r'COLONY_IMPACT \d+ (goal|obstacle)',episodes[seed])
        if len(impacts)<r['hits']:
            raise ValueError('Missing collision attribution')
        blocked = np.array([truth[d['ack']][0] for d in diag])
        rows.append(dict(seed=seed,challenge=TASKS[seed%3],arrival=r['arrival'],
            ticks=len(diag),obstacles=impacts[:r['hits']].count('obstacle'),
            closest_pre_m=min(d['distance'] for d in diag),
            partial_frames=int(((blocked>0)&(blocked<512)).sum()),
            visible=r['post_visible'],correct=r['post_correct'],wrong=r['post_wrong'],
            early=r['initial'],eligible=r['eligible'],delay_ticks=r['delay'],
            reef_proposals=sum(bool(d.get('reef')) for d in diag),
            landmarks=float(np.mean([d['landmarks'] for d in diag])),
            control_ms=np.percentile(r['control'],[50,95]).tolist()))
    if not rows:
        raise ValueError(f'No completed probes in {folder}')
    result = dict(folder=str(folder),episodes=rows,arrivals=sum(r['arrival'] for r in rows),
                  obstacles=sum(r['obstacles'] for r in rows),
                  recall=sum(r['correct'] for r in rows)/max(1,sum(r['visible'] for r in rows)),
                  wrong=sum(r['wrong'] for r in rows))
    return result


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('logs',nargs='+',type=Path)
    p.add_argument('--out',type=Path,default=Path('Local/ch-results.json'))
    args = p.parse_args()
    records = {}
    seeds = None
    for path in args.logs:
        root = Path(path.read_text(encoding='utf-8-sig').splitlines()[0].split(' (')[0])
        report = score(root)
        batch = [r['seed'] for r in report['episodes']]
        if seeds is not None and batch!=seeds:
            raise ValueError('Unpaired swims')
        seeds = batch
        records[path.stem]=report
        print(path.stem,report['arrivals'],report['obstacles'],round(report['recall'],3),report['wrong'])
        for r in report['episodes']:
            print(r['challenge'],int(r['arrival']),r['obstacles'],r['partial_frames'],r['early'],
                r['delay_ticks'],r['correct'],r['visible'],r['reef_proposals'],round(r['landmarks'],2),
                np.round(r['control_ms'],1))
    args.out.write_text(json.dumps(records,indent=2))
