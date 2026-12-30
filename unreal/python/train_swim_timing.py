"""Fit timing heads on actual completed swims. Hold out whole reefs."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from swim_timing import features


def examples(rows,score,timed):
    # Contact tick is one-based. Do not let a later touch replace a miss.
    end = score.get('touch_tick') if timed else len(rows)
    if not end:
        return []
    result = []
    ring = False
    for i,row in enumerate(rows[:end]):
        pred = row['prediction']
        ring = pred.get('ring',ring)
        if 'goal' not in pred or row['escape']:
            continue
        if timed:
            if not pred.get('windows') or end-i>60:
                continue
            y = (end-i)*.05
        else:
            # True distance is used only offline to locate the next closest
            # pass. Right-censored tails on misses have no reliable label.
            if end-i<24 and not score['arrival']:
                continue
            future = [r['distance'] for r in rows[i:min(end,i+25)]]
            if score['arrival'] and end-i<=24:
                y = (end-i)*.05
            else:
                y = float(np.argmin(future))*.05
        result.append((features(pred,np.asarray(row['viewpoint']['body']),ring),y))
    return result


def traces(roots):
    visited = set()
    for root in roots:
        for marker in sorted(root.glob('*/scored.txt')):
            folder = Path(marker.read_text().strip()).resolve()
            if folder in visited:
                continue
            visited.add(folder)
            cfg = json.loads((folder/'trial.json').read_text())
            scores = json.loads((folder/'score.json').read_text())
            timed = cfg['objective']=='timed-touch'
            for arm in cfg['arms']:
                for i,score in enumerate(scores[arm]['records']):
                    trace = json.loads((folder/f'gaze-{i}-{arm}.json').read_text())
                    if trace['seed']!=score['seed'] or trace['seed']!=cfg['seeds'][i]:
                        raise ValueError('Unpaired score')
                    rows = trace['diagnostic']
                    if 'prediction' not in rows[0]:
                        continue
                    yield ('touch' if timed else 'lead'),score['seed'],examples(rows,score,timed)


def fit(swims,hold):
    # Each contributing swim has equal loss weight regardless of duration.
    def data(validation):
        xs,ys,ws = [],[],[]
        for seed,items in swims:
            if not items or (seed in hold)!=validation:
                continue
            for x,y in items:
                xs.append(x)
                ys.append(y)
                ws.append(1/len(items))
        if not xs:
            raise ValueError('Empty training or validation split')
        return torch.from_numpy(np.stack(xs)),torch.tensor(ys),torch.tensor(ws)
    x,y,w = data(False)
    xv,yv,wv = data(True)
    center,scale = x.mean(0),x.std(0,unbiased=False).clamp_min(.05)
    x,xv = [((v-center)/scale).clamp(-4,4) for v in (x,xv)]
    net = nn.Sequential(nn.Linear(x.size(1),24),nn.Tanh(),nn.Linear(24,1))
    opt = torch.optim.AdamW(net.parameters(),lr=.008)
    best = float('inf')
    for step in range(300):
        err = nn.functional.smooth_l1_loss(net(x).flatten(),y,beta=.15,reduction='none')
        loss = (err*w).sum()/w.sum()
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%5==4:
            with torch.no_grad():
                mae = float(((net(xv).flatten()-yv).abs()*wv).sum()/wv.sum())
                if mae<best:
                    params = [center,scale]+[p.detach().clone() for p in net.parameters()]
                    best,epoch = mae,step+1
    return params,dict(epoch=epoch,validation_mae_s=best,train_frames=len(y),validation_frames=len(yv),
                       swims=len(swims),train_swims=sum(bool(v) and k not in hold for k,v in swims),
                       validation_swims=sum(bool(v) and k in hold for k,v in swims))


def train(source,out,roots):
    torch.set_num_threads(1)
    torch.manual_seed(913)
    runs = list(traces(roots))
    seeds = sorted({s for _,s,_ in runs})
    hold = set(seeds[::5])
    ck = torch.load(source,map_location='cpu',weights_only=True)
    state = ck['rim_state']
    if state.get('attention_mode')!='shape' or 'swim_timing' in state:
        raise ValueError('Start with the original combined checkpoint')
    stats = dict(source_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),seeds=seeds,
                 validation=sorted(hold),roots=list(map(str,roots)))
    heads = {}
    for mode in ('lead','touch'):
        heads[mode],stats[mode] = fit([(s,v) for k,s,v in runs if k==mode],hold)
        print(mode,stats[mode])
    state.update(attention_mode='stereo',swim_timing=heads,swim_training=stats)
    if out.exists() or out.resolve()==source.resolve():
        raise FileExistsError('Use a new output checkpoint')
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(ck,out)
    out.with_suffix('.json').write_text(json.dumps(stats,indent=2))
    print(out)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('source',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    train(**vars(p.parse_args()))
