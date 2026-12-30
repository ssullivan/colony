"""Let each distilled student swim independently on reserved shape tasks."""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import ROOT, fingerprint
from .live import run
from .outer_trial import render_slot
from .replay import recordings, replay
from .spin_trial import WORLD


def trial(dataset,models,reference,out,periods=None,students=None):
    index = json.loads((dataset/'index.json').read_text())
    if fingerprint(WORLD)!=index['bundle']:
        raise ValueError('World differs from the demonstrations')
    if fingerprint(reference/'swims.pt') not in {s['sha256'] for s in index['splits']['test']['sources']}:
        raise ValueError('Expected a held-out panel')
    tasks = [e['task'] for e in recordings(reference) if e['task']['lesson']!='sphere']
    if periods:
        if not set(periods)<={t['spin'][0] for t in tasks}:
            raise ValueError('Requested period missing from reference')
        tasks = [t for t in tasks if t['spin'][0] in periods]
    arms = {}
    for name in students or ('recurrent','memoryless'):
        path = models/(('stereo' if name.startswith('stereo') else name)+'.pt')
        checkpoint = torch.load(path,map_location='cpu',weights_only=True)
        if checkpoint['dataset_sha256']!=fingerprint(dataset/'index.json'):
            raise ValueError('Wrong student split')
        if bool(checkpoint.get('recovery'))!=(name=='stereo_recovery'):
            raise ValueError('Wrong recovery setting for the selected student')
        # No camera geometry, lead controller or timing override. The
        # independent swimmer still runs its normal low-level pilot.
        arms[name] = (path,lambda *_:{})
    with render_slot(ROOT/'Local'):
        episodes = run(WORLD,out,tasks,arms,slot=7)
    for name,(path,_) in arms.items():
        block = [e for e in episodes if e['arm']==name]
        print(name,sum(e['terminal']=='paint' for e in block),'/',len(block),flush=True)
        replay(WORLD,path,out,spin_arm=name)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('dataset','models','reference','out'):
        parser.add_argument(name,type=Path)
    parser.add_argument('--periods',type=float,nargs='+')
    parser.add_argument('--students',choices=['recurrent','memoryless','stereo','stereo_extended','stereo_recovery'],nargs='+')
    trial(**vars(parser.parse_args()))
