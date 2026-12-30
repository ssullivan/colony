"""Offline supervision from synchronized Unreal open water recordings."""
import argparse
import copy
import json
from pathlib import Path
import numpy as np
import torch

from joint_intercept import History,InterceptNet,KNOTS


def labels(root,spec):
    table = {}
    routes = set()
    for line in (root/f"worker-{spec['slot']}.log").read_text(errors='replace').splitlines():
        if 'OPEN_LABEL ' in line:
            ack,*values = line.split('OPEN_LABEL ')[1].split()
            if int(ack) in table:
                raise ValueError('Duplicate frame ID')
            table[int(ack)] = np.array(values,float).reshape(2,3)/100
        if 'REEF_ROUTES ' in line:
            seed,_,mask,clear = map(int,line.split('REEF_ROUTES ')[1].split())
            if mask!=255 or not clear:
                raise ValueError('Obstructed worker')
            routes.add(seed)
    if not routes.issuperset(s for s,_,_ in spec['tasks']):
        raise ValueError('Missing open-water sweep')
    return table


def samples(rows,table):
    history = History()
    acks = [r['ack'] for r in rows]
    if not np.all(np.diff(acks)==2):
        raise ValueError('Nonconsecutive observation')
    truth = np.stack([table[a] for a in acks+[acks[-1]+2]])
    for i,r in enumerate(rows):
        x = history.push(r['prediction'])
        valid = i+KNOTS<len(truth)
        if x is None or not valid.any() or r['escape']:
            continue
        # Label future target displacement from the current true body, then
        # express it in the estimated odometry frame used by the live planner.
        future = truth[np.minimum(i+KNOTS,len(truth)-1),1]
        y = future-truth[i,0]+r['viewpoint']['body']-[6.8,0.,0.]
        body = truth[np.minimum(i+KNOTS,len(truth)-1),0]
        yield x,y,valid,y+body-future


def dataset(root,spec):
    table = labels(root,spec)
    train,valid = [],[]
    seeds = []
    for i,(seed,path,shape) in enumerate(spec['tasks']):
        trace = json.loads((root/f'{seed}-current.json').read_text())
        if trace['seed']!=seed or trace['beacon']!=shape:
            raise ValueError('Mismatched episode')
        validation = i<10 and i%2==(i//2)%2
        if validation:
            seeds.append(seed)
        (valid if validation else train).extend(samples(trace['diagnostic'],table))
    def tensors(rows):
        return tuple(torch.as_tensor(np.stack(x),dtype=torch.float32) for x in zip(*rows))
    return tensors(train),tensors(valid),seeds


def fit(root,out):
    spec = json.loads((root/'experiment.json').read_text())
    if spec['network'] or not spec['glide'] or len(spec['tasks'])<20:
        raise ValueError('Collect at least two full training blocks with glide')
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(497)
    torch.set_num_threads(2)
    (x,y,mask,body),(xv,yv,mv,bv),held = dataset(root,spec)
    net = InterceptNet()
    opt = torch.optim.AdamW(net.parameters(),lr=.003)
    best = float('inf')
    for epoch in range(100):
        for idx in torch.randperm(len(x)).split(128):
            # Mirror transverse and vertical axes consistently across time.
            signs = torch.randint(2,(len(idx),3))*2.-1
            signs[:,0] = 1.
            z = x[idx].clone()
            z[:,:30] *= signs.repeat(1,10)
            pred = net(z)
            target = y[idx]*signs[:,None]
            err = torch.nn.functional.smooth_l1_loss(pred,target,beta=.15,reduction='none')
            loss = (err.mean(2)*mask[idx]).sum()/mask[idx].sum()
            # Mix actual future fish positions with nearby proposed positions
            # to learn from near misses even when a swim stops at first arrival.
            proposal = torch.where(torch.rand(len(idx),1,1)<.5,
                                   body[idx]*signs[:,None],target+.4*torch.randn_like(target))
            gap = (proposal-pred).norm(dim=2)
            hit = ((proposal-target).norm(dim=2)<=.6).float()
            logits = net.logits(gap,torch.tensor(KNOTS)*.05,z[:,30:31],z[:,32:33])
            bce = torch.nn.functional.binary_cross_entropy_with_logits(logits,hit,reduction='none')
            loss += .12*(bce*mask[idx]).sum()/mask[idx].sum()
            opt.zero_grad()
            loss.backward()
            opt.step()
        with torch.no_grad():
            dist = (net(xv)-yv).norm(dim=2)
            score = float((dist*mv).sum()/mv.sum())
            if score<best:
                best,weights,step = score,copy.deepcopy(net.state_dict()),epoch+1
    net.load_state_dict(weights)
    with torch.no_grad():
        def errors(pred):
            return (((pred-yv).norm(dim=2)*mv).sum(0)/mv.sum(0)).tolist()
        baseline = xv[:,None,:3]+xv[:,None,3:6]*(torch.tensor(KNOTS)*.05+xv[:,30:31])[:,:,None]
        logits = net.logits((net(xv)-bv).norm(dim=2),torch.tensor(KNOTS)*.05,xv[:,30:31],xv[:,32:33])
        brier = (logits.sigmoid()-((bv-yv).norm(dim=2)<=.6).float()).square()
        meta = dict(contact_brier=float((brier*mv).sum()/mv.sum()),source=spec['source'],seeds=[t[0] for t in spec['tasks']],validation=held,
                    epoch=step,train_frames=len(x),validation_frames=len(xv),
                    horizons_s=(KNOTS*.05).tolist(),network_m=errors(net(xv)),constant_velocity_m=errors(baseline))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(json.dumps(meta,indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('out',type=Path)
    fit(**vars(parser.parse_args()))
