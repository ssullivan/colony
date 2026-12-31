"""Predict misses from the first five plans. Hold out each complete draw."""
import argparse
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from .outer_audit import write
from .replay import recordings
from .turn_ranking import Ranker


def features(trace):
    first = trace[78]['hull_plan']
    if not first.get('advance_s') or first['shape_vote']!=2:
        raise ValueError('Expected an early cube plan')
    plans = [first]+[row['hull_revision'] for row in trace[79:83]]
    if len(plans)!=5:
        raise ValueError('Expected four revisions')
    y,z = first['axis']
    return np.array([[p['cost'],p['angle'],p['seconds'],*p['params'],
                      abs(y),abs(z),first['depth_m'],first['center_error']] for p in plans])


def predict(x,miss,held,kind,device):
    train = x[~held]
    z = ((x-train.mean((0,1)))/train.std((0,1)).clip(.001)).clip(-4.,4.)
    data = torch.as_tensor(z,dtype=torch.float32,device=device)
    inputs = data[~held]
    labels = torch.as_tensor(miss[~held],dtype=torch.float32,device=device)
    torch.manual_seed(193)
    model = Ranker(x.shape[-1],kind).to(device)
    opt = torch.optim.AdamW(model.parameters(),lr=.005,weight_decay=.02)
    for _ in range(60):
        loss = F.binary_cross_entropy_with_logits(model(inputs).mean(1),labels)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    with torch.no_grad():
        return model(data[held]).mean(1).sigmoid().cpu().numpy()


def study(panels,device):
    rows,history = [],[]
    for panel in panels:
        for e in recordings(panel):
            if e['arm']!='surface_cadence' or e['task']['lesson']!='cube':
                raise ValueError('Use original cube swims only')
            history.append(features(e['outer']))
            rows.append(dict(panel=panel.name,seed=e['seed'],miss=int(e['terminal']!='paint')))
    if len({r['seed']%(61<<22) for r in rows})!=len(rows):
        raise ValueError('Repeated start family')
    x = np.stack(history)
    miss = np.array([r['miss'] for r in rows])
    groups = np.array([r['panel'] for r in rows])
    if len(np.unique(groups))<2:
        raise ValueError('Require separate training and evaluation panels')
    for group in np.unique(groups):
        held = groups==group
        scores = {k:predict(x,miss,held,k,device) for k in ('linear','mlp','gru')}
        scores['ensemble'] = np.mean(list(scores.values()),axis=0)
        for j,i in enumerate(np.flatnonzero(held)):
            rows[i].update(cost=x[i,-1,0],**{k:float(s[j]) for k,s in scores.items()})
    for key in ('cost',*scores):
        score = np.array([r[key] for r in rows])
        diff = score[miss==1,None]-score[miss==0]
        auc = ((diff>0)+.5*(diff==0)).mean()
        print(key,'AUC',round(auc,3),'misses among seven highest risks',miss[score.argsort()[-7:]].sum())
    return rows


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--device',default='cuda')
    args = parser.parse_args()
    write(args.out,study(args.panels,args.device))
