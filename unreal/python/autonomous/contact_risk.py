"""Choose among recorded approaches by learning first-contact risk."""
from pathlib import Path
import argparse

import torch
from torch import nn

from .policy import DT,bounded
from .motor_response import STEPS,state,restore as load_motor

NAMES = ('glimpse','clock_turn','clock_motor')


def features(history,base,event,deltas,motor):
    """Sensor prefix, clock prediction and simulated command effects only."""
    x = history[-1]
    eta = event['eta']
    mark = x.new_tensor(event['mark'])
    along = mark[1:].flip(0)
    axis = along/along.norm().clamp_min(.01)
    u = min(5,int(2*eta))
    path = x[5:19].view(2,7)
    lateral = 2*(path[:,u+1]-path[:,u])
    speed = x[80]
    phase = torch.atan2(along.norm(),-mark[0])
    now = torch.stack((phase,x[55]*(eta-x[60]),speed,base[2]-speed,
                       x[67],axis@lateral,lateral.norm(),axis@base[:2],
                       x[4]-1.3*eta,x[56],mark[2].abs()))
    age = torch.arange(STEPS,dtype=x.dtype)*DT
    taper = (2.-3.*age/eta).clamp(0.,1.)
    commands = bounded(base+deltas[:,None,:]*taper[:,None])
    response = motor(state(history[-4:]),commands)
    change = response-response[:1]
    travel = change[:,2]
    heading = change[:,:2]@axis
    advance = x[55]*travel/1.3+heading*max(.1,eta-.25)*.65/.425
    action = torch.stack((deltas[:,2],deltas[:,:2]@axis,travel,heading,phase-advance),1)
    return torch.cat((now.expand(len(action),-1),action),1),change


def collect(root,motor,groups):
    from .clock_report import compare
    from .outer_audit import clocks,worker_log
    from .replay import recordings
    from .swim_memory import sequence
    rows = []
    for fold,group in enumerate(groups):
        paths = [root/name for name in group]
        times = [clocks(worker_log(path)) for path in paths]
        for swims in zip(*(recordings(p) for p in paths),strict=True):
            a,b,c = swims
            if tuple(e['arm'] for e in swims)!=NAMES or a['task']['lesson']!='cube':
                raise ValueError('Expected Glimpse, full steering and motor forecast cubes')
            compare(a,b)
            compare(a,c)
            event = c['clock_event']
            if not event or 'response' not in event:
                continue
            i = event['tick']
            other = b['clock_event']
            if any(event[k]!=other[k] for k in ('tick','mark','eta')):
                raise ValueError('Different trigger state')
            x = sequence(c)[max(0,i-79):i+1]
            base = c['mentor'][i]
            torch.testing.assert_close(base,a['applied'][i,:3],rtol=0,atol=0)
            deltas = x.new_tensor([[0.,0.,0.],other['delta'],event['delta']])
            obs,change = features(x,base,event,deltas,motor)
            torch.testing.assert_close(change[-1],x.new_tensor(event['response']),atol=1e-6,rtol=0)
            labels = []
            for e,(frames,touches) in zip(swims,times,strict=True):
                if e['terminal'] not in ('paint','miss'):
                    raise ValueError('Expected first touch')
                t = touches[int(e['ack'][-1])]-frames[int(e['ack'][i])][0]
                labels.append([float(e['terminal']=='paint'),float(t<event['eta']-.1),
                               e['error_deg']/30.,t-event['eta']])
            rows.append((fold,a['seed'],obs,labels))
    if len({s%(61<<22) for _,s,_,_ in rows})!=len(rows):
        raise ValueError('Repeated starting family')
    return rows


def network(deep):
    if deep:
        return nn.Sequential(nn.Linear(16,32),nn.SiLU(),nn.Linear(32,16),nn.SiLU(),nn.Linear(16,4))
    return nn.Linear(16,4)


def score(logits):
    # Reward a painted first touch. Discount premature contact risk and
    # use time only for close decisions. Keep the original on weak evidence.
    hit,early,angle,delay = logits.unbind(-1)
    utility = hit.sigmoid()-.12*early.sigmoid()-.05*angle-.02*delay
    utility[...,0] += .04
    return utility


def fit(x,y,deep):
    mean = x.mean((0,1))
    std = x.flatten(0,1).std(0).clamp_min(.01)
    z = ((x-mean)/std).clamp(-3.,3.)
    models = []
    for seed in range(4):
        torch.manual_seed(7081+seed)
        net = network(deep).to(x.device)
        opt = torch.optim.AdamW(net.parameters(),lr=.018,weight_decay=.06)
        for _ in range(90):
            pred = net(z)
            loss = nn.functional.binary_cross_entropy_with_logits(pred[...,:2],y[...,:2])
            loss += nn.functional.smooth_l1_loss(pred[...,2:],y[...,2:],beta=.1)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        models.append(net.cpu().state_dict())
    return dict(models=models,mean=mean.cpu(),std=std.cpu(),deep=deep)


def predictor(data):
    nets = []
    for weights in data['models']:
        net = network(data['deep'])
        net.load_state_dict(weights)
        nets.append(net.eval().requires_grad_(False))
    def predict(x):
        z = ((x-data['mean'])/data['std']).clamp(-3.,3.)
        return torch.stack([net(z) for net in nets]).mean(0)
    return predict


def restore(path,motor_hash):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['dt']!=DT or data['motor']!=motor_hash:
        raise ValueError('Contact risk requires the training motor model and cadence')
    return predictor(data)


def select(predict,motor,history,base,event,turn,adjustment):
    deltas = torch.stack((torch.zeros_like(turn),turn,adjustment))
    obs,changes = features(history,base,event,deltas,motor)
    pred = predict(obs)
    choice = int(score(pred).argmax())
    event.update(choice=NAMES[choice],hit_probability=pred[:,0].sigmoid().tolist(),
                 early_probability=pred[:,1].sigmoid().tolist())
    return deltas[choice],changes[choice]


def train(root,motor_path,groups,out,device):
    from .benchmark import fingerprint
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    rows = collect(root,load_motor(motor_path),groups)
    folds,seeds,obs,targets = zip(*rows)
    x,y = torch.stack(obs),torch.tensor(targets,dtype=torch.float32)
    print('Eligible starts',len(rows),'hits by action',y[:,:,0].sum(0).tolist(),flush=True)
    if len(set(folds))<2:
        raise ValueError('Need multiple panels')
    results = []
    for deep in (False,True):
        predictions = torch.zeros_like(y)
        for fold in sorted(set(folds)):
            test = torch.tensor(folds)==fold
            fitted = fit(x[~test].to(device),y[~test].to(device),deep)
            predictions[test] = predictor(fitted)(x[test])
        actions = score(predictions).argmax(-1)
        picked = y[torch.arange(len(x)),actions]
        brier = (predictions[...,:2].sigmoid()-y[...,:2]).square().mean((0,1))
        print('MLP' if deep else 'linear', 'hits',int(picked[:,0].sum()),'early',int(picked[:,1].sum()),
              'Brier hit/early',brier.tolist(),'choices',actions.bincount(minlength=3).tolist(),flush=True)
        results.append((int(picked[:,0].sum()),-float(brier.sum()),deep))
    deep = max(results)[2]
    data = fit(x.to(device),y.to(device),deep)
    data.update(dt=DT,motor=fingerprint(motor_path),families=sorted(s%(61<<22) for s in seeds))
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(data,out)
    print('Selected', 'MLP' if deep else 'linear')


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('root','motor_path','out'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--groups',action='append',nargs=3,required=True)
    parser.add_argument('--device',default='cuda')
    train(**vars(parser.parse_args()))
