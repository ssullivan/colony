"""Fine-tune the open-water predictor on first physical contacts."""
import argparse
import copy
import hashlib
import json
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from joint_intercept import History,KNOTS,STEPS
from physical_intercept import ContactNet,interpolate
from score_tracker import first_touches,impact_log,impacts
from train_joint_intercept import labels


def read_trial(root):
    spec = json.loads((root/'experiment.json').read_text())
    if not spec.get('physical') or not spec['glide']:
        raise ValueError('Expected full physical-contact swims with glide')
    truth = labels(root,spec)
    events = first_touches((root/f"worker-{spec['slot']}.log").read_text(errors='replace'))
    return spec,truth,events,impact_log(root)


def episode(root,seed,shape,arm,table,events,collision_log):
    rec = json.loads((root/f'{seed}-{arm}.json').read_text())
    rows = rec['diagnostic']
    if rec['seed']!=seed or rec['beacon']!=shape or len(rows)!=215 or rec['arrival'] is not None:
        raise ValueError('Incorrect seed, target or duration')
    hits = impacts(rec,collision_log)
    acks = [r['ack'] for r in rows]
    if not np.all(np.diff(acks)==2):
        raise ValueError('Discontinuous episode')
    truth = np.stack([table[a] for a in acks+[acks[-1]+2]])
    contact = next((i+1 for i,a in enumerate(acks) if a in events),None)
    if 'goal' in hits and contact is None:
        raise ValueError('Missing touch label')
    return rows,truth,contact,hits.count('obstacle')


def examples(rows,truth,touch):
    # Observation i precedes command i. A first touch on that transition
    # belongs to i+1. No samples or target supervision after that event.
    end = touch if touch is not None else len(rows)
    h = np.arange(1,STEPS+1)
    history = History()
    ring = False
    for i,r in enumerate(rows[:end]):
        p = r['prediction']
        ring = p.get('ring',ring)
        x = history.push(p)
        if x is None or r['escape'] or p['age']>.45:
            continue
        times = np.minimum(i+h,end)
        origin = truth[i,0]-r['viewpoint']['body']+[6.8,0.,0.]
        relative = truth[times]-origin
        valid = i+h<=end
        # Score a proposal within the last three ticks before first contact.
        # A complete miss supplies negatives throughout its recorded horizon.
        hit = valid & (touch is not None) & (i+h>=end-2)
        yield x,relative[:,0],relative[:,1],valid,hit,p['radius'],float(ring)


def fit(root,parent,out):
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(673)
    torch.set_num_threads(2)
    spec,table,events,log = read_trial(root)
    digest = hashlib.sha256(parent.read_bytes()).hexdigest()
    if not spec['solo'] or spec['network']!=digest:
        raise ValueError('Need solo training recordings from the parent network')
    state = torch.load(parent,map_location='cpu',weights_only=True)
    net = ContactNet()
    net.forecast.load_state_dict({k[4:]:v for k,v in state['weights'].items() if k.startswith('net.')})
    train,validation = [],[]
    held,stats = [],[]
    for i,(seed,path,shape) in enumerate(spec['tasks']):
        rows,truth,touch,_ = episode(root,seed,shape,'joint',table,events,log)
        valid = i<10 and i%2==(i//2)%2
        if valid:
            held.append(seed)
        data = list(examples(rows,truth,touch))
        stats.append(dict(seed=seed,path=path,shape=shape,touch=touch,frames=len(data)))
        (validation if valid else train).extend(data)
    def pack(data):
        return tuple(torch.as_tensor(np.stack(v),dtype=torch.float32) for v in zip(*data))
    train,validation = pack(train),pack(validation)
    if not train[4].any():
        raise ValueError('Missing positive training examples')
    h = torch.arange(1,STEPS+1)*.05
    def loss(batch,mirror):
        x,fish,target,valid,y,radius,ring = batch
        if mirror:
            signs = torch.randint(2,(len(x),3))*2.-1
            signs[:,0] = 1.
            x[:,:30] *= signs.repeat(1,10)
            fish = fish*signs[:,None]
            target = target*signs[:,None]
        future = interpolate(net(x),(x[:,:3]+x[:,3:6]*x[:,30:31]))
        err = F.smooth_l1_loss(future,target,beta=.15,reduction='none').mean(2)
        # Give the final approach extra weight, including near misses.
        weight = valid*(1+2*((target-fish).norm(dim=2)<1.2))
        logits = net.logits(future-fish,h,x[:,30:31],x[:,32:33],radius[:,None],ring[:,None])
        bce = F.binary_cross_entropy_with_logits(logits,y,reduction='none',pos_weight=torch.tensor(12.))
        return ((err+.25*bce)*weight).sum()/weight.sum()
    optimizer = torch.optim.AdamW([dict(params=net.forecast.parameters(),lr=.00035),
                                   dict(params=net.surface.parameters(),lr=.003)])
    best = np.inf
    for epoch in range(55):
        for idx in torch.randperm(len(train[0])).split(128):
            optimizer.zero_grad()
            value = loss(tuple(t[idx] for t in train),True)
            value.backward()
            optimizer.step()
        with torch.no_grad():
            score = loss(validation,False).item()
            if score<best:
                best,weights,step = score,copy.deepcopy(net.state_dict()),epoch+1
    meta = dict(parent=digest,seeds=[s['seed'] for s in stats],validation=held,stats=stats,
                epoch=step,validation_loss=best,train_frames=len(train[0]),validation_frames=len(validation[0]))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print('Epoch',step,'frames',len(train[0]),len(validation[0]),'touches',sum(s['touch'] is not None for s in stats))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    for name in ('root','parent','out'):
        p.add_argument(name,type=Path)
    fit(**vars(p.parse_args()))
