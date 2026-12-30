"""Compare open-loop body models on the same executed request sequences."""
import argparse
import json
from pathlib import Path
import torch
from motor_dynamics import restore
from train_dynamics import windows,pack,errors
from train_physical_intercept import read_trial,episode
from open_water import digest
from pilot import Pilot


def audit(root,checkpoint,motor):
    torch.set_num_threads(2)
    spec,table,events,log = read_trial(root)
    net,meta = restore(motor)
    if spec['dynamics']!=digest(motor) or meta['source']!=digest(checkpoint):
        raise ValueError('Motor or body model mismatch')
    pilot = Pilot(torch.load(checkpoint,map_location='cpu',weights_only=True)['body'])
    pilot.net.requires_grad_(False)
    groups = {'all':[], 'loop_sphere':[]}
    for seed,path,shape in spec['tasks']:
        if seed in meta['seeds']:
            raise ValueError('Repeated training episode')
        arms = ('timing','replan') if spec.get('replan') else 'ABCD'
        for arm in arms:
            rows,truth,touch,_ = episode(root,seed,shape,arm,table,events,log)
            before = rows[:touch-1] if touch else rows
            traces = list(windows(before,truth[:,0],pilot))
            groups['all'].extend(traces)
            if path=='loop' and shape==0:
                groups['loop_sphere'].extend(traces)
    results = {name:errors(net,pack(rows,pilot.net)) for name,rows in groups.items()}
    (root/'fixed_commands.json').write_text(json.dumps(results,indent=2))
    print(results)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for key in ('root','checkpoint','motor'):
        p.add_argument(key,type=Path)
    audit(**vars(p.parse_args()))
