"""Compare two frozen interceptors with a paired shape swap on each reef."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time

import numpy as np

from report_interceptor import contact_delta


def schedule(first):
    for i,(motion,pulse) in enumerate([('zigzag','pulse'),('loop','medium'),('decelerate','mediumslow')]):
        for path in (motion,pulse):
            for swap in range(2):
                yield first+2*i*75653,path,('reverse-mixed' if swap else 'mixed')


def run(root,candidate,current,first):
    root.mkdir(parents=True,exist_ok=True)
    for j,(seed,path,targets) in enumerate(schedule(first)):
        block = root/f'{j:02}-{path}-{targets}'
        block.mkdir(exist_ok=True)
        command = [sys.executable,'-u','python/eval_fovea.py',str(candidate),'--against',str(current),
                   '--tracker','current','--multi-reef','--compare-routes','--targets',targets,
                   '--first',str(seed),'--count','2','--slot','8','--target-path',path,'--watch-tracker']
        if path in ('pulse','medium','mediumslow'):
            command += ['--objective','timed-touch','--size','minimum' if path=='pulse' else 'medium',
                        '--pulse-offset','.85' if path=='mediumslow' else '.35']
        manifest = block/'command.json'
        if manifest.exists() and json.loads(manifest.read_text())!=command:
            raise ValueError('Use fresh output for changed command')
        manifest.write_text(json.dumps(command))
        marker = block/'scored.txt'
        if marker.exists():
            continue
        print('Starting',block,flush=True)
        with (block/'swim.log').open('w') as log:
            subprocess.run(command,stdout=log,stderr=subprocess.STDOUT,check=True)
        folder = (block/'swim.log').read_text().splitlines()[0].split(' (')[0]
        time.sleep(4)
        with (block/'score.log').open('w') as log:
            subprocess.run([sys.executable,'python/score_tracker.py',folder],
                           stdout=log,stderr=subprocess.STDOUT,check=True)
        marker.write_text(folder)
        summarize(root)


def summarize(root):
    groups = {}
    settings = None
    rows = []
    for marker in sorted(root.glob('*/scored.txt')):
        folder = Path(marker.read_text())
        trial = json.loads((folder/'trial.json').read_text())
        score = json.loads((folder/'score.json').read_text())
        config = [trial[k] for k in ('files','route_hash','baseline_route_hash','vision','optimizations',
                                    'attention_modes','torch','threads')]
        if trial['attention_modes']!=['legacy','shape'] or (settings and config!=settings):
            raise ValueError('Check both controller configurations')
        settings = config
        timed = trial['objective']=='timed-touch'
        for i,code in enumerate(trial['beacons']):
            shape = 'torus' if code==193 else 'sphere'
            key = ('timed' if timed else 'moving')+'-'+shape
            for arm in ('current','directional'):
                rec = score[arm]['records'][i]
                diag = json.loads((folder/f'gaze-{i}-{arm}.json').read_text())['diagnostic']
                if not all('prediction' in frame for frame in diag):
                    raise ValueError('Missing interceptor')
                ts = [r['control_ms'] for r in diag]
                delta = contact_delta(dict(path=trial['target_path'],offset=trial['pulse_offset']),rec) if timed else None
                rows.append(dict(group=key,arm=arm,path=trial['target_path'],seed=rec['seed'],
                                 success=rec['arrival'],passed=rec['passed'],hits=rec['contacts'],
                                 touched=rec.get('touched',0),error_ms=None if delta is None else 1000*delta,
                                 boosts=sum(r['prediction'].get('attention_gain',1.)>1.01 for r in diag),
                                 rim=sum(r['prediction'].get('stereo_support')=='rim' for r in diag)))
                groups.setdefault((key,arm),[]).extend(ts)
    totals = []
    for (key,arm),times in sorted(groups.items()):
        subset = [r for r in rows if r['group']==key and r['arm']==arm]
        errors = [abs(r['error_ms']) for r in subset if r['error_ms'] is not None]
        totals.append(dict(group=key,arm=arm,n=len(subset),p95=round(float(np.percentile(times,95)),2),
                           mae_ms=round(float(np.mean(errors)),2) if errors else None,
                           **{k:sum(r[k] for r in subset) for k in ('success','touched','passed','hits','boosts','rim')}))
    if len(rows)==48:
        for arm in ('current','directional'):
            for task in ('timed','moving'):
                sets = [[(r['seed'],r['path']) for r in rows if r['group']==task+'-'+shape and r['arm']==arm]
                        for shape in ('sphere','torus')]
                if len(set(sets[0]))!=6 or sorted(sets[0])!=sorted(sets[1]):
                    raise ValueError('Unmatched shape swap')
    (root/'results.json').write_text(json.dumps(dict(totals=totals,swims=rows),indent=2))
    print('Completed',len(rows),'swims',flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for field in ('root','candidate','current'):
        p.add_argument(field,type=Path)
    p.add_argument('--first',type=int,default=1810000000)
    run(**vars(p.parse_args()))
