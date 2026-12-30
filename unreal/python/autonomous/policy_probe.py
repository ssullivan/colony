"""Measure dependence on visual updates during held-out teacher playback."""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import fingerprint
from .imitation import batch, change_mask, load_split
from .outer_audit import write
from .policy import bounded, load_student
from .train_pixel import paired


def freeze(x):
    fixed = x.clone()
    fixed[...,:64] = x[:,:1,:64]
    return fixed


@torch.no_grad()
def compare(dataset,cache,world,stereo,extended,out,device,recovery=None):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    index = json.loads((dataset/'index.json').read_text())
    test = batch(load_split(dataset,index,'test'))
    pixels = paired(dataset,cache,index,'test',device)
    valid = pixels['valid']
    rows = []
    models = [('recurrent',world/'recurrent.pt'),('memoryless',world/'memoryless.pt'),
              ('stereo',stereo/'stereo.pt'),('stereo_extended',extended/'stereo.pt')]
    if recovery:
        models.append(('stereo_recovery',recovery/'stereo.pt'))
    for name,path in models:
        meta = torch.load(path,map_location='cpu',weights_only=True)
        if meta['dataset_sha256']!=fingerprint(dataset/'index.json'):
            raise ValueError('Different demonstration split')
        net = load_student(path,index['world'],index['vision']).to(device)
        x = test['x'].to(device).clone()
        if hasattr(net,'encode_eyes'):
            features = torch.cat([net.vision(b) for b in pixels['frames'][valid].split(256)])
            x[...,:64][valid] = features
        target = test['target'][...,:3].to(device)
        regular = bounded(net(x)[0])
        frozen = bounded(net(freeze(x))[0])
        time = torch.arange(x.size(1),device=device)
        masks = dict(acquire=(time[None,:]<40)&(time[None,:]>0),
                     changes=change_mask(test).to(device),all=time[None,:]>0)
        for part,mask in masks.items():
            score = mask & test['imitate'].to(device)
            row = dict(model=name,subset=part,ticks=int(score.sum()))
            for key,diff in [('normal',regular-target),('frozen',frozen-target),('change',regular-frozen)]:
                error = diff[score].abs()
                row[key+'_turn_rad_s'] = float(error[:,:2].mean())
                row[key+'_speed_mps'] = float(error[:,2].mean())
            rows.append(row)
    write(out,rows)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    for field in ('dataset','cache','world','stereo','extended','out'):
        p.add_argument(field,type=Path)
    p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--recovery',type=Path)
    compare(**vars(p.parse_args()))
