"""Replay the rotating target controller on recorded eyes and sensors, without Unreal."""
import argparse
from contextlib import nullcontext
import json
from pathlib import Path
import sys
from unittest.mock import patch

import numpy as np
import torch

from control_replay import Recording
import open_water
import propulsion_trial as trial
from window_panel import design


def run(root,out,panel,bundle,seeds,fast=False):
    source = json.loads((root/'experiment.json').read_text())
    if source['window_part'] not in ('adv-sweep','adv-fast'):
        raise ValueError('Expected a recomputed-contact recording')
    tapes = {s:Recording(root/f'{s}-Y.json') for s in seeds}
    original = trial.run_trial
    def replay(*args):
        spec = args[9]
        if fast:
            from launch_physics import DLL
            spec['launch_kernel'] = open_water.digest(DLL)
        else:
            spec.pop('launch_kernel',None)
        for name in ('source','vision','rotation_timing_hash','steering_hash','surge',
                     'window_hash','decision_manifest','tasks','drive_kernel','rotation_ticks'):
            if spec[name]!=source[name]:
                raise ValueError('Replay configuration differs at '+name)
        spec['tasks'] = [t for s in seeds for t in source['tasks'] if t[0]==s]
        if len(spec['tasks'])!=len(seeds):
            raise ValueError('Unknown scenario')
        return original(*args)

    def order(spec):
        spec['arms'] = {'Y':design(spec)[1]['Y']}
        return ['Y']

    class Recorded:
        settings = []
        def setup(self,*args,**kwargs):
            pass

    def swim(env,ck,policy,model,seed,path,stage,capture):
        tape = tapes[seed]
        return real_swim(tape,ck,policy,model,seed,path,stage,capture=False)

    real_swim = trial.swim
    # Leave checkpoint loading, seed initialization, planner setup and the
    # control loop intact. No worker, live dashboard I/O or physics step.
    with patch.multiple(trial,run_trial=replay,rotation_order=order,swim=swim,
                        worker=lambda *a:nullcontext(Recorded()),publish=lambda *a:None,
                        verify=lambda *a:None):
        runs = Path('python/runs')
        def weights(name):
            return runs/name/'latest.pt'
        open_water.run(weights('school-1798485901454086700'),out,network=weights('joint-1'),
                       first=source['first'],repeats=7,slot=8,physical=True,
                       contact_network=weights('physical-1'),dynamics=weights('motor-dynamics-1'),
                       memory=weights('gap-memory-1'),gap_only=True,timing=weights('lead-1'),
                       parallel_drives=True,strategic=weights('strategic-1'),retarget=weights('reach-1'),
                       course=weights('course-2'),propulsion=weights('surge-1'),
                       boundary=weights('boundary-2'),boundary_world=weights('school-1798554763054310800'),
                       hybrid_world=weights('school-1798556952534389800'),rotating=True,
                       rotation_panel='steering',rotation_timing=runs/'tilted-contact-1/arrival.json',
                       steering_model=runs/'contact-feedback-1/model.json',decision_manifest=panel,
                       decision_part=source['decision_part'],decision_rule=bundle)

    details = []
    for s,tape in tapes.items():
        frames = json.loads((out/f'{s}-Y.json').read_text())['diagnostic']
        if len(frames)!=len(tape.rows):
            raise ValueError('Frame count mismatch')
        mismatch = sum(any(r[k]!=q[k] for k in ('action','fin')) for r,q in zip(frames,tape.rows))
        details.append(dict(seed=s,frames=len(frames),mismatch=mismatch,
                            commands=tape.actions,ms=[r['control_ms'] for r in frames],
                            perception=[r['perception_ms'] for r in frames],
                            decisions=[r['control_ms'] for r in frames
                                       if r['prediction'].get('window',{}).get('options')]))
    result = dict(python=sys.version,torch=torch.__version__,numpy=np.__version__,cases=details)
    (out/'timing.json').write_text(json.dumps(result,allow_nan=False))
    ms = [m for d in details for m in d['ms'][10:]]
    print(sys.version.split()[0],torch.__version__,np.__version__,len(ms),'post-warmup ticks',
          'median, p95',np.percentile(ms,[50,95]),'command mismatches',sum(d['mismatch'] for d in details))


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    for field in ('root','out','panel','bundle'):
        cli.add_argument(field,type=Path)
    cli.add_argument('seeds',type=int,nargs='+')
    cli.add_argument('--fast',action='store_true')
    run(**vars(cli.parse_args()))
