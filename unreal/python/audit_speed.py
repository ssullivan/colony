"""Replay speed estimates from the sensor history alone, stopping before contact."""
from pathlib import Path
import argparse
import json

import numpy as np
import torch

from open_water import digest
from pilot import Pilot
from speed_estimate import SpeedEstimate
from train_physical_intercept import read_trial,episode


def replay(root,checkpoint,probe):
    torch.set_num_threads(1)
    spec,table,events,log = read_trial(root)
    if not spec.get('learn_speed') or spec['source']!=digest(checkpoint):
        raise ValueError('Need the exact base checkpoint and a speed trial')
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    pilot = Pilot(ck['body'])
    # This reference is only for scoring. Turns change the current component
    # along the body and need not have the same speed as this straight run.
    reference = next(r['measured_mps'] for r in json.loads((probe/'speeds.json').read_text())
                     if r['drive']=='cruise' and not r['change'] and np.isclose(r['scale'],spec['drag_scale']))
    result = []
    for seed,path,shape in spec['tasks']:
        rows,_,tick,_ = episode(root,seed,shape,'water',table,events,log)
        estimate = SpeedEstimate(pilot.net)
        limits = []
        plans = 0
        for r in rows[:tick]:
            estimate.observe(np.asarray(r['sensors'],dtype=np.float32))
            want = estimate.stats()
            if want['age']!=r['water']['age'] or any(not np.isclose(want[k],r['water'][k])
                                                      for k in want if k!='age'):
                raise ValueError('Online estimate inconsistent with sensor replay')
            if want['age'] is not None and want['age']<=10:
                limits.append(estimate.limit)
                plans += int('search' in r['prediction'])
        if not limits:
            raise ValueError('No estimate')
        result.append(dict(seed=seed,path=path,plans=plans,ticks=len(limits),
                           median_mps=float(np.median(limits)),nominal_mps=estimate.nominal,
                           reference_mps=reference))
    (root/'estimates.json').write_text(json.dumps(result,indent=2))
    print(result)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('probe',type=Path)
    replay(**vars(p.parse_args()))
