"""Run a locked panel with separate, reset controllers."""
import argparse
import json
from pathlib import Path

from .general_control import ARMS, General
from .rotation_split import BASE, verify
from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD
from .benchmark import fingerprint
from .live import run
from .paint import Pace
from .pursuit import Motion, load_pursuit
from .steering import VisualSteering
from .timing import load_timing


def weights(name,folder):
    if name=='original':
        return CLOCK
    if name=='retained':
        return folder/'retained.json'
    if name in ('baseline','rotation'):
        return BASE
    return folder/('broad.json' if name=='broad' else 'motion.json')


def trial(manifest,digest,folder,out,arms):
    if len(set(arms))!=len(arms) or 'baseline' not in arms:
        raise ValueError('Choose unique controllers including baseline')
    spec = verify(manifest,digest)
    visual = VisualSteering(TURN,STUDENT)
    clock = load_timing(CLOCK,visual)
    lead = load_pursuit(LEAD,visual)
    hashes = {name:fingerprint(weights(name,folder)) for name in arms}

    def factory(name):
        def options(*_):
            pace = Pace(clock,visual.sight,track=True)
            if name=='original':
                return dict(steering=visual,timing=pace,motion=Motion(lead))
            pace.correction = General(clock,name,weights(name,folder))
            if pace.correction.sha256!=hashes[name]:
                raise ValueError('Weights changed during the panel')
            return dict(steering=visual,timing=pace,motion=Motion(lead))
        return STUDENT,options

    run(WORLD,out,spec['tasks'],{name:factory(name) for name in arms})
    (out/'design.json').write_text(json.dumps(dict(manifest=digest,arms=hashes,split=spec['split'],
                                                   repeats=spec['repeats']),indent=2))


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest',type=Path)
    p.add_argument('digest')
    p.add_argument('folder',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--arms',nargs='+',choices=(*ARMS,'retained','original'),default=ARMS)
    trial(**vars(p.parse_args()))
