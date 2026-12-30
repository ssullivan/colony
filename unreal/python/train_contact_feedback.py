"""Fit steering feedback on whole combined-controller swims. No vision or motor updates."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from contact_feedback import VERSION,FEATURES,LAYERS,SCALES,X_SIGNS,Y_SIGNS,prepare,forward
from feedback_data import collect,metrics


class Predictor(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.ModuleList(nn.Linear(cols,rows) for rows,cols in LAYERS)

    def forward(self,x):
        trunk,steer,merge,head = self.layers
        state = torch.tanh(trunk(x))
        turn = steer(state)
        out = head(torch.tanh(merge(torch.cat((state,turn),-1))))
        return torch.cat((turn,out),-1)


def pack(episodes):
    x,y,weights = [],[],[]
    for episode in episodes:
        samples = episode['examples']
        for r in samples:
            # Equal total weight per swim. Emphasize the launch decision.
            mass = .65/len(samples)+.35*r['commit']
            value = np.zeros(7)
            value[:2] = r['turn']
            if r['touched']:
                value[2:5] = np.subtract(r['point'],r['anchor'])
                value[5] = np.clip(r['eta']-r['scheduled'],-1.5,1.5)
                value[6] = 1.
            x.append(X_SIGNS*r['x'])
            y.append(Y_SIGNS*(value/SCALES))
            weights.extend([mass]*4)
    if not x:
        raise ValueError('No launch records')
    return tuple(torch.tensor(v,dtype=torch.float32) for v in
                 (np.concatenate(x),np.concatenate(y),np.asarray(weights)))


def objective(output,y,mass):
    diff = nn.functional.smooth_l1_loss(output[:,:6],y[:,:6],reduction='none',beta=.6)
    reach = nn.functional.binary_cross_entropy_with_logits(output[:,6],y[:,6],reduction='none')
    # Timeouts still supervise steering and reachability. They never teach
    # a fictional arrival time or a point on an untouched surface.
    loss = (diff[:,:2].mean(1)+y[:,6]*(diff[:,2:5].mean(1)+.4*diff[:,5])+.12*reach)
    return (loss*mass).sum()/mass.sum()


def fit(episodes,epochs=120):
    x,y,w = pack(episodes)
    nets = []
    for seed in (111,223,337):
        torch.manual_seed(seed)
        model = Predictor()
        opt = torch.optim.AdamW(model.parameters(),lr=.008,weight_decay=.035)
        for _ in range(epochs):
            loss = objective(model(x),y,w)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),2.)
            opt.step()
        params = [p.detach().numpy().tolist() for p in model.parameters()]
        # Portable inference is pure NumPy. Verify before saving weights.
        np.testing.assert_allclose(forward([np.asarray(a) for a in params],x[:16].numpy()),
                                   model(x[:16]).detach().numpy(),atol=5.e-6,rtol=1.e-5)
        nets.append(params)
    return dict(version=VERSION,features=FEATURES,networks=nets,epochs=epochs)


def score_examples(model,episodes):
    """Frozen prediction on the actions actually proposed by combined C."""
    nets = prepare(model)
    samples = [r for episode in episodes for r in episode['examples']]
    if not samples:
        return []
    x = np.asarray([r['x'] for r in samples])[:,None,:]*X_SIGNS
    ensemble = np.stack([(forward(net,x)*Y_SIGNS).mean(1) for net in nets])*SCALES
    predictions = ensemble.mean(0)
    result = []
    for r,y in zip(samples,predictions):
        prediction = dict(turn_yz=y[:2].tolist(),contact_m=(r['anchor']+y[2:5]).tolist(),
                          remaining_s=max(.017,r['scheduled']+float(np.clip(y[5],-.65,.65))),
                          reach=float(1./(1.+np.exp(-y[6]))))
        result.append(dict(r,prediction=prediction))
    return result


def block_folds(episodes):
    blocks = list(dict.fromkeys(e['block'] for e in episodes))
    if len(blocks)<4 or len(blocks)%4:
        raise ValueError('Expected at least four complete blocks')
    for b in blocks:
        rows = [e for e in episodes if e['block']==b]
        if len(rows)!=4 or len({e['path'] for e in rows})!=4:
            raise ValueError('Incomplete or duplicated scenario family')
    # In each eight consecutive blocks hold out one standard and one varied
    # block per fold. No two directions or shapes from one start can split.
    return {b:(i//2+i%2)%4 for i,b in enumerate(blocks)}


def train(roots,dest):
    torch.set_num_threads(1)
    if dest.exists():
        raise FileExistsError('Refusing to overwrite a trained checkpoint')
    episodes = []
    parent = None
    for root in roots:
        tags,rows,_ = collect(root,training=True)
        if parent is not None and parent!=tags:
            raise ValueError('Mixed controllers or optics in the training collection')
        parent = tags
        episodes.extend(rows)
    if len({r['seed'] for r in episodes})!=len(episodes):
        raise ValueError('Duplicate swim in training set')
    folds = block_folds(episodes)
    # Tune within the collection. Only the separate live panel is a final test.
    choices = []
    for epochs in (20,55,120):
        held = []
        for i in range(4):
            train_rows = [e for e in episodes if folds[e['block']]!=i]
            test_rows = [e for e in episodes if folds[e['block']]==i]
            candidate = fit(train_rows,epochs)
            held.extend(score_examples(candidate,test_rows))
        launch = metrics([r for r in held if r['commit']])
        frames = metrics(held)
        # Prioritize position error at commitment, then the entire approach.
        cost = .6*launch['learned_cm']+.4*frames['learned_cm']
        choices.append((cost,epochs,held,launch,frames))
        print('Grouped validation',epochs,cost,flush=True)
    _,epochs,held,launch,frames = min(choices,key=lambda row:row[0])
    validation = dict(launch=launch,all_frames=frames,
                      epoch_scores_cm={str(v[1]):v[0] for v in choices})
    model = fit(episodes,epochs)
    model.update(parents=parent,training_seeds=[e['seed'] for e in episodes],
                 training_blocks=list(folds),folds=folds,validation=validation,
                 train=dict(swims=len(episodes),contacts=sum(e['touched'] for e in episodes),
                            marked=sum(e['marked'] for e in episodes),
                            conditions=dict(Counter(e['path'] for e in episodes)),
                            no_launch=[e['seed'] for e in episodes if not e['examples']]))
    prepare(model)
    dest.parent.mkdir(exist_ok=True,parents=True)
    with dest.open('x') as f:
        json.dump(model,f,allow_nan=False)
    (dest.parent/(dest.stem+'-validation.json')).write_text(json.dumps(
        dict(train=model['train'],validation=validation,folds=folds,held=held),allow_nan=False))
    print(dest,model['train'],validation,flush=True)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('output',type=Path)
    cli.add_argument('roots',nargs='+',type=Path)
    args = cli.parse_args()
    train(args.roots,args.output)
