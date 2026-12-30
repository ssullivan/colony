"""Paired regression and unseen-reef comparisons. Run one worker at a time."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time

import numpy as np


def experiments(fresh_first=None):
    if fresh_first is not None:
        # Two reefs per path, one sphere and one torus, then swap shapes.
        for i,path in enumerate(('zigzag','loop','accelerate','decelerate','rectangle','wander')):
            start = fresh_first+i*2*75653
            yield 'new',start,2,path,0.
            yield 'new',start,2,('pulse','medium','mediumslow')[i%3],(.35 if i<3 else .85)
        return
    # Same eight legacy reef seeds in two blocks. Use different shapes
    # on the moving and timed repeats of every new and original reef.
    for i,(moving,timed) in enumerate([('wander','pulse'),('rectangle','mediumslow')]):
        start = 1494000000+i*4*75653
        yield 'original',start,4,moving,0.
        yield 'original',start,4,timed,0.
    for i,path in enumerate(('zigzag','loop','accelerate','decelerate','rectangle','wander')):
        start = 1611000000+i*5*75653
        yield 'new',start,5,path,0.
        yield 'new',start,5,('pulse','medium','mediumslow')[i%3],(.35 if i<3 else .85)


def run(candidate,baseline,out,fresh_first=None):
    out.mkdir(exist_ok=True,parents=True)
    for index,(group,seed,count,mode,offset) in enumerate(experiments(fresh_first)):
        folder = out/f'{index:02}-{group}-{mode}'
        folder.mkdir(exist_ok=True)
        timed = mode in ('pulse','medium','mediumslow')
        args = [sys.executable,'-u','python/eval_fovea.py',str(candidate),
                '--against',str(baseline),'--tracker','current','--multi-reef','--compare-routes',
                '--targets','reverse-mixed' if timed else 'mixed','--first',str(seed),
                '--count',str(count),'--slot','8','--target-path',mode,'--watch-tracker']
        if timed:
            args += ['--objective','timed-touch','--size','minimum' if mode=='pulse' else 'medium',
                     '--pulse-offset',str(offset)]
        manifest = folder/'command.json'
        if manifest.exists() and json.loads(manifest.read_text())!=args:
            raise ValueError('Use a new results directory for a changed trial')
        manifest.write_text(json.dumps(args))
        marker = folder/'scored.txt'
        if marker.exists():
            continue
        print('Starting',index,mode,flush=True)
        with (folder/'swim.log').open('w') as log:
            subprocess.run(args,stdout=log,stderr=subprocess.STDOUT,check=True)
        trial = Path((folder/'swim.log').read_text().splitlines()[0].split(' ')[0])
        time.sleep(4)
        with (folder/'score.log').open('w') as log:
            subprocess.run([sys.executable,'python/score_tracker.py',str(trial)],
                           stdout=log,stderr=subprocess.STDOUT,check=True)
        marker.write_text(str(trial))
        summarize(out)


def summarize(out):
    data = {}
    for marker in sorted(out.glob('*/scored.txt')):
        folder = Path(marker.read_text())
        trial = json.loads((folder/'trial.json').read_text())
        score = json.loads((folder/'score.json').read_text())
        group = marker.parent.name.split('-')[1]
        timed = trial['objective']=='timed-touch'
        item = dict(group=group,path=trial['target_path'],timed=timed,folder=str(folder),
                    offset=trial['pulse_offset'],beacons=trial['beacons'])
        for arm in ('current','directional'):
            item[arm] = score[arm]['records']
            item[arm+'_p95'] = score[arm]['all']['timing']['control_ms'][1]
        data[marker.parent.name] = item
    report = {}
    for group in ('original','new'):
        for timed in (False,True):
            subset = [d for d in data.values() if d['group']==group and d['timed']==timed]
            if not subset:
                continue
            name = group+('-timed' if timed else '-moving')
            summary = report[name] = {}
            wins = []
            for arm in ('current','directional'):
                records = [r for d in subset for r in d[arm]]
                if len({r['seed'] for r in records})!=len(records):
                    raise ValueError('Duplicate reef')
                totals = {k:sum(r.get(k,0) for r in records)
                          for k in ('arrival','passed','contact','contacts','clean','touched','near_time')}
                totals.update(n=len(records),p95_max=max(d[arm+'_p95'] for d in subset))
                summary[arm] = totals
                wins.append(np.array([r['clean'] for r in records]))
            delta = wins[1]-wins[0]
            boot = np.random.default_rng(724).choice(delta,(20000,len(delta))).mean(1)
            summary.update(gained=int((delta>0).sum()),lost=int((delta<0).sum()),
                           interval=np.percentile(boot,[2.5,97.5]).tolist())
            print(name,len(delta),int(wins[0].sum()),int(wins[1].sum()),flush=True)
    (out/'results.json').write_text(json.dumps(dict(summary=report,trials=data),indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for key in ('candidate','baseline','out'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--fresh-first',type=int,help='Run the paired twelve-reef evaluation starting at this seed')
    run(**vars(parser.parse_args()))
