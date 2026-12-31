"""Score complete alternative approaches, holding out one start at a time.

Only the scoring step uses measured motion. The models compare completed
plans offline and are not on the real-time command path.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from copy import copy
import csv
from itertools import product
from pathlib import Path

import numpy as np

from .outer_audit import write

LIMIT = 180/7
OPTIONS = tuple(product((.55,1.85),(-.02,0.,.02),(0.,1.)))


def approaches(seed,state,track,reference):
    from .hull_plan import peak_window,proposals,refine_route
    from .hull_native import Native
    from .hull_rollout import STEP,SUBSTEPS
    back = Native(shape=2)
    eta,(direction,pick) = peak_window(track,3.)
    j = np.argmax(abs(direction))

    def solve(option):
        finish,offset,tilt = option
        fitted = copy(track)
        fitted.depth -= track.range_correction
        d = direction.copy()
        d[1-j] = np.sign(track.axis[1-j])*tilt
        d /= np.linalg.norm(d)
        search = proposals(state,None,0.,track.axis,track.phase,track.rate,eta+offset,
                           backend=back,track=fitted,rounds=2,count=96,rolling=True,
                           tangent=True,returning=True,turns=0,finish=finish,
                           position_margin=.005,nominal_weight=4.,revisions_limit=38,
                           cross_goal=(d,pick))
        for seq,info in refine_route(search,state,track,back):
            pass
        path,pose = back.rollout(*state[:4],seq[None],state[4])
        center,cube = reference(np.arange(len(seq)*SUBSTEPS)*STEP)
        measured = back.contact(path,pose,center,cube,edges=True)[1][0]
        return dict(seed=seed,finish=finish,offset=offset,tilt=tilt,correct=True,
                    angle=info['angle'],cost=info['cost'],seconds=info['seconds'],reference=measured)

    with ThreadPoolExecutor(max_workers=5) as pool:
        yield from pool.map(solve,OPTIONS)


def grouped(rows):
    blocks = {}
    for r in rows:
        key = tuple(float(r[k]) for k in ('finish','offset','tilt'))
        block = blocks.setdefault(int(r['seed']),{})
        if key in block or key not in OPTIONS or str(r['correct'])!='True':
            raise ValueError('Expected one corrected approach per option')
        block[key] = [float(r[k]) for k in ('angle','cost','seconds','reference')]
    if len(blocks)<2 or any(len(b)!=len(OPTIONS) for b in blocks.values()):
        raise ValueError('Need complete grids from at least two starts')
    seeds = sorted(blocks)
    table = np.array([[blocks[s][k] for k in OPTIONS] for s in seeds])
    if not np.isfinite(table).all():
        raise ValueError('Invalid route data')
    return seeds,table


def features(table):
    angle,cost,seconds = table[:,:,:3].transpose(2,0,1)
    finish,offset,tilt = np.array(OPTIONS).T
    return np.stack(np.broadcast_arrays((angle.clip(0,45)-LIMIT)/5,cost.clip(0,3)-1,
                   (seconds-4)/2,finish-1,offset*50,tilt-.5),axis=-1)


def held_out(x,y,hidden,device):
    """Separate weights for every fold. No row from the test start enters training."""
    import torch
    from torch import nn
    torch.manual_seed(60)
    n = len(x)
    inputs = torch.tensor(x,dtype=torch.float32,device=device)
    labels = torch.tensor(y,dtype=torch.float32,device=device)
    scores = []
    for i in range(n):
        mask = torch.arange(n,device=device)!=i
        model = (nn.Sequential(nn.Linear(x.shape[-1],hidden),nn.Tanh(),nn.Linear(hidden,1))
                 if hidden else nn.Linear(x.shape[-1],1)).to(device)
        opt = torch.optim.AdamW(model.parameters(),lr=.04,weight_decay=.03)
        train,target = inputs[mask],labels[mask]
        for _ in range(100):
            opt.zero_grad()
            loss = nn.functional.binary_cross_entropy_with_logits(model(train).squeeze(-1),target)
            loss.backward()
            opt.step()
        with torch.no_grad():
            scores.append(model(inputs[i]).squeeze(-1))
    return torch.stack(scores).cpu().numpy()


def compare(rows,device):
    seeds,table = grouped(rows)
    x = features(table)
    angle,cost,seconds,reference = table.transpose(2,0,1)
    hit = reference<=LIMIT
    ranks = dict(angle=angle.argmin(1),cost=cost.argmin(1),
                 linear=held_out(x,hit,0,device).argmax(1),
                 mlp=held_out(x,hit,16,device).argmax(1))
    out = []
    for i,seed in enumerate(seeds):
        row = dict(seed=seed,possible=int(hit[i].sum()),predicted=int((angle[i]<=LIMIT).sum()))
        for name,indices in ranks.items():
            j = indices[i]
            row[name+'_option'] = int(j)
            row[name+'_forecast'] = angle[i,j]
            row[name+'_reference'] = reference[i,j]
            row[name+'_hit'] = int(hit[i,j])
        out.append(row)
    return out


if __name__=='__main__':
    import torch
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('grid',type=Path)
    parser.add_argument('summary',type=Path)
    parser.add_argument('--panels',type=Path,nargs='+',help='Regenerate the grid from verified recordings')
    args = parser.parse_args()
    if args.panels:
        from .clearance_study import capture
        rows = [r for p in args.panels
                for seed,state,_,track,_,_,reference,_,_ in capture(p,continuous=True)
                for r in approaches(seed,state,track,reference)]
        grouped(rows)
        write(args.grid,rows)
    with args.grid.open() as f:
        rows = list(csv.DictReader(f))
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    print('Training on',device,flush=True)
    result = compare(rows,device)
    write(args.summary,result)
    print('Starts with a hit',sum(r['possible']>0 for r in result),len(result))
    for name in ('angle','cost','linear','mlp'):
        print(name,sum(r[name+'_hit'] for r in result))
