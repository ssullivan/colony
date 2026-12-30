"""Check paired obstacle and task outcomes on live CPU-controller runs."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import json
from pathlib import Path

from compare_control import compare, read


MODES = {'reference':'reference','fast':'map,reuse,overlap,detector,encode,drive'}


def run(root,candidate,current,mirror=False,loop=False):
    import os
    import subprocess
    import sys
    import time
    from trial_interceptor import experiments

    root.mkdir(parents=True,exist_ok=False)
    for j,(index,start) in enumerate(((6,0),(11,0),(12,2),(15,2))):
        if (mirror and index not in (6,12)) or (loop and index!=6):
            continue
        group,seed,_,path,offset = list(experiments())[index]
        timed = path in ('pulse','mediumslow')
        block = f'{index:02}-{group}-{path}'
        cmd = [sys.executable,'-u','python/eval_fovea.py',str(candidate),'--against',str(current),
               '--tracker','current','--multi-reef','--compare-routes','--targets',
               'reverse-mixed' if timed else 'mixed','--first',str(seed+start*75653),
               '--count','2','--slot','8','--target-path',path,'--watch-tracker']
        if timed:
            cmd += ['--objective','timed-touch','--size','minimum' if path=='pulse' else 'medium',
                    '--pulse-offset',str(offset)]
        for mode in (('reference','fast') if j%2==0 and not (mirror or loop) else ('fast','reference')):
            out = root/f'{block}-{mode}'
            out.mkdir()
            (out/'command.json').write_text(json.dumps(cmd))
            env = dict(os.environ,COLONY_FAST=MODES[mode])
            print(out,flush=True)
            with (out/'swim.log').open('w') as log:
                subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
            trial = (out/'swim.log').read_text().splitlines()[0].split(' (')[0]
            time.sleep(4)
            with (out/'score.log').open('w') as log:
                subprocess.run([sys.executable,'python/score_tracker.py',trial],stdout=log,
                               stderr=subprocess.STDOUT,check=True,env=env)
            (out/'scored.txt').write_text(trial)


def evaluate(root,mirror=False,loop=False):
    blocks = {}
    for marker in sorted(root.glob('*/scored.txt')):
        block,mode = marker.parent.name.rsplit('-',1)
        folder = Path(marker.read_text().strip())
        trial = read(folder/'trial.json')
        score = read(folder/'score.json')
        expected = MODES[mode]
        if trial['optimizations']!=expected:
            raise ValueError(f'Unexpected controller in {folder}')
        group = blocks.setdefault(mode,{})
        item = group[block] = dict(folder=str(folder),group='confirmation',timed=trial['objective']=='timed-touch')
        for arm in ('current','directional'):
            rows = score[arm]['records']
            if len(rows)!=2 or [r['seed'] for r in rows]!=trial['seeds']:
                raise ValueError('Missing or mismatched seeds')
            item[arm] = rows
    required = {'06-new-loop','11-new-pulse','12-new-rectangle','15-new-mediumslow'}
    if mirror:
        required = {'06-new-loop','12-new-rectangle'}
    if loop:
        required = {'06-new-loop'}
    for mode in ('reference','fast'):
        if set(blocks.get(mode,{}))!=required:
            raise ValueError(f'Incomplete {mode} comparison')
        out = root/mode
        out.mkdir(exist_ok=True)
        (out/'results.json').write_text(json.dumps(dict(trials=blocks[mode]),indent=2))
    compare(root/'reference',root/'fast',full=True)
    measured = read(root/'fast/parity.json')
    failed = []
    for arm in ('current','directional'):
        if measured['groups'][arm]['after']['p95']>CONTROL_BUDGET_MS:
            failed.append((arm,'p95'))
        for timed in (False,True):
            cases = [k for k,t in blocks['reference'].items() if t['timed']==timed]
            if not cases:
                continue
            metrics = ['arrival','passed','clean','route_correct']+(['touched','timed'] if timed else [])
            for field in metrics+['contacts']:
                paired = [(k,a['seed'],a[field],b[field]) for k in cases for a,b in
                          zip(blocks['reference'][k][arm],blocks['fast'][k][arm])]
                before = sum(x for _,_,x,_ in paired)
                after = sum(y for _,_,_,y in paired)
                print(arm,'timed' if timed else 'moving',field,before,after,
                      [p for p in paired if p[2]!=p[3]])
                if (any(y>x for _,_,x,y in paired) if field=='contacts' else after<before):
                    failed.append((arm,timed,field))
    (root/'gates.json').write_text(json.dumps(dict(failures=failed),indent=2))
    print('Failed gates',failed)
    return not failed


def replay(root):
    """Replay both sets of live observations with the opposite controller."""
    import os
    import subprocess
    import sys
    for source,target in [('reference','fast'),('fast','reference')]:
        subprocess.run([sys.executable,'python/verify_control.py',str(root/source),
                        str(root/f'replay-{target}')],check=True,
                       env=dict(os.environ,COLONY_FAST=MODES[target]))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('--run',nargs=2,metavar=('CANDIDATE','CURRENT'),type=Path)
    parser.add_argument('--replay',action='store_true')
    parser.add_argument('--mirror',action='store_true',help='Repeat moving blocks only, fast first')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--stable',action='store_true',help='Compare stabilized fast gaze with original reference')
    group.add_argument('--matched-loop',action='store_true',help='Stabilize both controllers on loop reefs only, fast first')
    args = parser.parse_args()
    if args.stable or args.matched_loop:
        MODES['fast'] += ',gaze'
    if args.matched_loop:
        MODES['reference'] = 'gaze'
    if args.run:
        run(args.root,*args.run,mirror=args.mirror,loop=args.matched_loop)
    passed = evaluate(args.root,args.mirror,args.matched_loop)
    if args.replay:
        replay(args.root)
    raise SystemExit(0 if passed else 1)
