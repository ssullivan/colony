"""Compare both frozen target forecasts on identical pre-touch observations."""
import argparse
from pathlib import Path
import json
import numpy as np
import torch

from joint_intercept import restore,KNOTS
from physical_intercept import load_contact
from train_physical_intercept import read_trial,episode,examples
from open_water import digest


@torch.inference_mode()
def compare(root,parent,candidate):
    torch.set_num_threads(1)
    spec,table,events,log = read_trial(root)
    if digest(parent)!=spec['network'] or digest(candidate)!=spec['contact']:
        raise ValueError('Different model')
    old,_ = restore(parent)
    new,_ = load_contact(candidate)
    result = []
    for seed,path,shape in spec['tasks']:
        rows,truth,touch,_ = episode(root,seed,shape,'joint',table,events,log)
        x,_,target,valid,*_ = [np.stack(v) for v in zip(*examples(rows,truth,touch))]
        target = target[:,KNOTS-1]
        mask = valid[:,KNOTS-1]
        errors = [np.linalg.norm(net(torch.from_numpy(x)).numpy()-target,axis=-1)
                  for net in (old.net,new.net)]
        result.append(dict(seed=seed,path=path,shape=shape,errors=np.stack([e[mask].mean() for e in errors]).tolist()))
    for key,group in [('all',result),('loop spheres',[r for r in result if r['path']=='loop' and r['shape']==0])]:
        print(key,len(group),np.mean([r['errors'] for r in group],axis=0))
    (root/'forecast_audit.json').write_text(json.dumps(result,indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for key in ('root','parent','candidate'):
        parser.add_argument(key,type=Path)
    compare(**vars(parser.parse_args()))
