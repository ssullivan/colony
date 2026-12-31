"""Predict first-touch outcomes with groups of available motion signals."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .motion_inputs import extract
from .replay import recordings
from .policy import DT


def collect(root,out):
    torch.set_num_threads(1)
    rows = []
    counts = Counter()
    for scores in sorted(root.glob('*/shapes.csv')):
        panel = scores.parent
        if not (panel/'swims.pt').is_file() or panel.name.startswith('size20-'):
            continue
        with scores.open() as f:
            labels = {int(r['seed']):r for r in csv.DictReader(f)}
        with torch.serialization.safe_globals([np._core.multiarray.scalar,np.dtype,
                np.dtypes.Float64DType,np.dtypes.Float32DType,np.dtypes.Int64DType]):
            episodes = recordings(panel)
        for e in episodes:
            if not e['task'].get('shape_panel') or not {'motion','sight','timing'}<=e.keys():
                counts['unsupported'] += 1
                continue
            if e['terminal']=='timeout':
                counts['timeout'] += 1
                continue
            tick,groups = extract(e)
            if groups is None:
                counts['no_approach'] += 1
                continue
            score = labels[e['seed']]
            if score['terminal']!=e['terminal'] or not np.isclose(float(score['angle_deg']),e['error_deg']):
                raise ValueError(panel)
            rows.append(dict(panel=panel.name,seed=e['seed'],shape=score['shape'],
                             period=float(score['period']),tick=tick,hit=int(score['hit']),
                             angle=e['error_deg'],seconds=float(score['seconds'])-tick*DT,
                             inputs=groups))
    print('Scored',len(rows),Counter(r['shape'] for r in rows),counts,flush=True)
    with out.open('x') as f:
        json.dump(rows,f,allow_nan=False,default=float)


def folds(rows,split):
    start = np.array([r['seed']%(61<<22) for r in rows])
    periods = np.array([r['period'] for r in rows])
    key = periods if split=='period' else start
    keys = np.random.default_rng(2791).permutation(np.unique(key))
    if len(keys)<5:
        raise ValueError('Need five distinct groups')
    for part in np.array_split(keys,5):
        test = np.isin(key,part)
        train = ~test & ~np.isin(start,start[test])
        if not train.any():
            raise ValueError('No independent training data')
        yield train,test


def predict(x,y,weight,parts,width,steps=80,dropout=0.,seed=73451):
    """Train independent folds in parallel. Normalization uses training rows only."""
    torch.manual_seed(seed)
    mask = x.new_tensor(np.stack([tr for tr,_ in parts]))[:,:,None]*weight[None,:,None]
    mask = mask/mask.sum(1,keepdim=True)
    mean = (mask*x).sum(1,keepdim=True)
    scale = (mask*(x-mean).square()).sum(1,keepdim=True).sqrt().clamp_min(.01)
    z = ((x-mean)/scale).clamp(-5,5)
    sizes = [x.size(1),*width,3]
    params = []
    for a,b in zip(sizes,sizes[1:]):
        params.extend([nn.Parameter(x.new_empty(len(parts),a,b).normal_(0.,1/a**.5)),
                       nn.Parameter(x.new_zeros(len(parts),1,b))])
    optimizer = torch.optim.AdamW(params,lr=.008,weight_decay=.03)
    def forward(training=False):
        out = z
        for j in range(0,len(params),2):
            out = torch.bmm(out,params[j])+params[j+1]
            if j<len(params)-2:
                out = torch.nn.functional.silu(out)
                out = torch.nn.functional.dropout(out,p=dropout,training=training)
        return out
    for _ in range(steps):
        out = forward(True)
        hit = torch.nn.functional.binary_cross_entropy_with_logits(
            out[:,:,0],y[None,:,0].expand_as(out[:,:,0]),reduction='none')
        reg = torch.nn.functional.smooth_l1_loss(out[:,:,1:],y[None,:,1:].expand_as(out[:,:,1:]),
                                               reduction='none').sum(-1)
        loss = ((hit+reg)*mask[:,:,0]).sum()
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    with torch.no_grad():
        result = forward()
        result[:,:,0].sigmoid_()
        held = x.new_tensor(np.stack([te for _,te in parts]))
        return (result*held[:,:,None]).sum(0)


def compact(row):
    x = row['inputs']
    return x['timing']+[x['quality'][2],x['relative'][12],x['paint'][3],
                         x['object'][23],x['body'][9]]


def evaluate(source,out,device,regularize=False):
    rows = json.loads(source.read_text())
    groups = list(rows[0]['inputs'])
    counts = Counter(r['seed']%(61<<22) for r in rows)
    weight = torch.tensor([1/counts[r['seed']%(61<<22)] for r in rows],device=device)
    weight = weight/weight.sum()
    y = torch.tensor([[r['hit'],r['angle']/30,np.log1p(max(0,r['seconds']))]
                      for r in rows],dtype=torch.float32,device=device)
    variants = {'timing':['timing'],'all':groups}
    for name in groups[1:]:
        variants['add_'+name] = ['timing',name]
        variants['omit_'+name] = [g for g in groups if g!=name]
    print(len(rows),len(counts),Counter(r['period'] for r in rows),flush=True)
    results = []
    if regularize:
        variants = {'timing':['timing'],'compact':[],'all':groups}
    for split in ('start','period'):
        parts = list(folds(rows,split))
        for name,selected in variants.items():
            x = torch.tensor([sum((r['inputs'][g] for g in selected),[]) if selected else compact(r)
                              for r in rows],
                             dtype=torch.float32,device=device)
            for width in ([(32,24),(128,96,64)] if name in ('timing','all','compact') else [(32,24)]):
                if regularize:
                    p = torch.stack([predict(x,y,weight,parts,width,steps=45,dropout=.25,seed=s)
                                     for s in (73451,42169,51051)]).mean(0)
                else:
                    p = predict(x,y,weight,parts,width)
                errors = torch.stack([(p[:,0]-y[:,0]).square(),30*(p[:,1]-y[:,1]).abs(),
                                      (p[:,2].clamp(0,5).exp()-y[:,2].exp()).abs()],1)
                metrics = (errors*weight[:,None]).sum(0).tolist()
                if not np.isfinite(metrics).all():
                    raise ValueError('Nonfinite predictions')
                results.append(dict(split=split,features=name,width='x'.join(map(str,width)),
                                    inputs=x.size(1),swims=len(rows),starts=len(counts),
                                    brier=round(metrics[0],5),angle_mae=round(metrics[1],3),
                                    seconds_mae=round(metrics[2],3)))
                print(split,name,width,[round(v,4) for v in metrics],flush=True)
    with out.open('x',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=results[0])
        writer.writeheader()
        writer.writerows(results)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--evaluate',choices=['cuda','cpu'])
    parser.add_argument('--regularize',action='store_true')
    args = parser.parse_args()
    if args.evaluate:
        evaluate(args.root,args.out,args.evaluate,args.regularize)
    else:
        collect(args.root,args.out)
