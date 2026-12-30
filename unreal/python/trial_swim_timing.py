"""Compare combined, stereo-only and swim-calibrated stereo on fresh paired reefs."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time

def schedule(first):
    for path,start,count in [('loop',0,3),('decelerate',3,3),('pulse',0,2),('medium',2,2),('mediumslow',4,2)]:
        for targets in ('mixed','reverse-mixed'):
            yield first+start*75653,path,targets,count


def run(root,checkpoint,first):
    root.mkdir(parents=True,exist_ok=True)
    for j,(seed,path,targets,count) in enumerate(schedule(first)):
        block = root/f'{j:02}-{path}-{targets}'
        block.mkdir(exist_ok=True)
        command = [sys.executable,'-u','python/eval_fovea.py',str(checkpoint),
                   '--tracker','current','--multi-reef','--no-glide','--timing-trial','--factorial',str((j//2+j%2)%3),
                   '--targets',targets,'--first',str(seed),'--count',str(count),'--slot','8',
                   '--target-path',path,'--watch-tracker']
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
        print('Scored',folder,flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('--first',type=int,default=1926000000)
    run(**vars(p.parse_args()))
