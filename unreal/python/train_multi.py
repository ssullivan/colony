"""Offline multi-label training and calibration. No simulator fields at inference."""
import argparse
import json
from pathlib import Path
from dataclasses import asdict
import numpy as np
import torch
from torch.nn import functional as F

from directional_policy import VISION, NAMES, views, load, front_depth
from directional_reefs import verify_multi
from projection import rectify


def fit(folder, parent, out, steps=225):
    torch.set_num_threads(2)
    torch.manual_seed(2091)
    paths = sorted(folder.glob('*.npy'))
    seeds = [int(p.stem) for p in paths]
    if len(seeds)<40:
        raise ValueError('Need at least 40 distinct layouts')
    records = verify_multi(folder,seeds)
    net = load(parent,VISION).requires_grad_(True)
    if net.classes!=8:
        raise ValueError('Requires eight-way initialization')
    images = np.stack([np.load(p) for p in paths])
    inputs = views(torch.from_numpy(images),8)
    mask = torch.tensor([records[k][0] for k in seeds])
    labels = ((mask[:,None] >> torch.arange(8)) & 1).float()
    depth = np.array([front_depth(rectify(pair,VISION)) for pair in images])
    target = np.array([records[k][1] for k in seeds])
    split = len(seeds)-16
    reliable = np.isfinite(depth[:split])
    if reliable.sum()<split//2:
        raise ValueError('Stereo calibration has too few matches')
    bias = float(np.median((target-depth)[:split][reliable]))
    estimates = np.where(np.isfinite(depth),np.clip(depth+bias,2.5,5.),3.6)
    print('range bias and validation MAE',bias,np.abs(estimates-target)[split:].mean(),flush=True)
    opt = torch.optim.AdamW(net.parameters(),lr=.0015)
    out.mkdir(parents=True,exist_ok=False)
    best = float('inf')
    for step in range(steps+1):
        if step%25==0:
            with torch.no_grad():
                logits = net(inputs[split:])
                truth = labels[split:]
                valid = int(truth.gather(1,logits.argmax(1,keepdim=True)).sum())
                exact = int(((logits>0)==truth.bool()).all(1).sum())
                loss = float(F.binary_cross_entropy_with_logits(logits,truth))
                print(step,valid,exact,round(loss,4),flush=True)
                if loss<best:
                    best = loss
                    meta = dict(vision=asdict(VISION),classes=NAMES,train=seeds[:split],
                                validation=seeds[split:],valid=valid,exact=exact,step=step,
                                parent=str(parent),multi=True,depth_bias=bias,
                                depth_mae=float(np.abs(estimates-target)[split:].mean()))
                    torch.save(dict(model=net.state_dict(),**meta),out/'best.pt')
                    (out/'training.json').write_text(json.dumps(meta,indent=2))
        if step==steps:
            break
        idx = torch.randint(split,(16,))
        batch = inputs[idx]
        if torch.rand(())<.5:
            batch = batch.flip(-1)
        loss = F.binary_cross_entropy_with_logits(net(batch+.06*torch.randn_like(batch)),labels[idx])
        opt.zero_grad()
        loss.backward()
        opt.step()


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for key in ('folder','parent','out'):
        parser.add_argument(key,type=Path)
    fit(**vars(parser.parse_args()))
