"""Learn the finite response to nine requested pitch, yaw and speed commands."""
from pathlib import Path

import torch
from torch import nn

from .policy import DT, bounded
from .swim_memory import partition

STEPS = 9


def state(x):
    # Pitch and yaw rates, acceleration, and the pilot's speed estimate.
    return torch.stack((-x[...,71],x[...,72],x[...,67],x[...,80]),-1)


def encode(history,commands):
    return torch.cat((history.flatten(-2),commands.flatten(-2)),-1)


def windows(rows):
    samples,labels = [],[]
    for row in rows:
        s = state(row['x'].float())
        if len(s)<STEPS+4:
            continue
        # At tick i the last observation precedes command i. Integrate
        # observations i+1 through i+9, never the collision frame.
        past = s.unfold(0,4,1).transpose(1,2)[:-STEPS]
        cmd = row['y'][3:-1,:3].float().unfold(0,STEPS,1).transpose(1,2)
        future = s[4:].unfold(0,STEPS,1)
        valid = row['valid'][3:-1].unfold(0,STEPS,1).all(-1)
        samples.append(encode(past,cmd)[valid])
        # Predict change relative to coasting at the current measured rates.
        diff = future.mean(-1)-past[:,-1]
        labels.append(diff[valid][:,[0,1,3]]*(STEPS*DT))
    return torch.cat(samples),torch.cat(labels)


class Feedback(nn.Module):
    """Estimate the typical closed-loop response given just one request."""
    def __init__(self):
        super().__init__()
        self.gru = nn.GRU(4,48,batch_first=True)
        self.head = nn.Sequential(nn.Linear(51,64),nn.SiLU(),nn.Linear(64,3))

    def forward(self,z):
        hidden = self.gru(z[:,:16].reshape(-1,4,4))[1][0]
        return self.head(torch.cat((hidden,z[:,16:19]),1))


def network(feedback=False):
    if feedback:
        return Feedback()
    return nn.Sequential(nn.Linear(43,96),nn.SiLU(),nn.Linear(96,64),nn.SiLU(),nn.Linear(64,3))


def choose(predict,x,base,axis,eta,phase,rate,*,limited=False):
    """Compare feasible commands against maintaining the current request."""
    # Score a grid with the same taper and physical clamps as live control.
    turn,speed = torch.cartesian_prod(x.new_tensor([0.,.04,.08,.12,-.04,-.08,-.12]),
                                     x.new_tensor([0.,.055,.11,.165,.22,-.055,-.11,-.165,-.22])).T
    delta = torch.cat((turn[:,None]*axis.flip(0),speed[:,None]),1)
    ages = torch.arange(STEPS,dtype=x.dtype)*DT
    w = (2.-3.*ages/eta).clamp(0.,1.)
    commands = bounded(base+delta[:,None,:]*w[:,None])
    response = predict(state(x[-4:]),commands)
    change = response-response[:1]
    # Advance along the spin direction by changing arrival time or heading.
    # Discount heading changes because the pilot keeps correcting the aim.
    heading = change[:,:2]@axis.flip(0)
    advance = rate*change[:,2]/1.3
    lateral = heading*max(.1,eta-.25)*.65/.425
    error = phase-.08-advance-lateral
    cost = error.square()+.003*(turn/.12).square()+.001*(speed/.22).square()
    if limited:
        # One original simulator tick of travel at approach speed. Large
        # heading changes can also move a corner into the nose's path.
        feasible = (change[:,2].abs()<=1.3/60)&(change[:,:2].norm(dim=1)<=.015)
        cost = cost.masked_fill(~feasible,float('inf'))
    best = int(cost.argmin())
    return delta[best],change[best]


def train(source,out,device,feedback=False):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    torch.manual_seed(271428)
    train_rows,test_rows = partition(torch.load(source,weights_only=True,map_location='cpu'))
    x,y = windows(train_rows)
    tx,ty = windows(test_rows)
    print(device,len(train_rows),len(test_rows),len(x),len(tx),flush=True)
    mean,std = x.mean(0),x.std(0).clamp_min(.01)
    scale = y.std(0).clamp_min(.01)
    z = ((x-mean)/std).clamp(-6.,6.).to(device)
    truth = (y/scale).to(device)
    net = network(feedback).to(device)
    opt = torch.optim.AdamW(net.parameters(),lr=.003)
    for i in range(2400):
        batch = torch.randint(len(z),(1024,),device=device)
        loss = nn.functional.smooth_l1_loss(net(z[batch]),truth[batch],beta=.1)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
    net.cpu().eval()
    with torch.no_grad():
        pred = net(((tx-mean)/std).clamp(-6.,6.))*scale
        # Also measure the deployment assumption when future requests
        # are unavailable. Compare to instantly obeying all commands.
        commands = tx[:,16:].reshape(-1,STEPS,3)
        held = encode(tx[:,:16].reshape(-1,4,4),commands[:,:1].expand_as(commands))
        frozen = net(((held-mean)/std).clamp(-6.,6.))*scale
        instant = (commands.mean(1)-tx[:,[12,13,15]])*(STEPS*DT)
        print('Instant MAE',(instant-ty).abs().mean(0).tolist(),
              'held request MAE',(frozen-ty).abs().mean(0).tolist())
        print('Coasting MAE',ty.abs().mean(0).tolist(),'learned MAE',(pred-ty).abs().mean(0).tolist())
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=net.state_dict(),mean=mean,std=std,scale=scale,dt=DT,feedback=feedback,
                    families=sorted({r['seed']%(61<<22) for r in train_rows})),out)


def restore(path):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['dt']!=DT:
        raise ValueError('Wrong motor cadence')
    net = network(data.get('feedback',False)).eval().requires_grad_(False)
    net.load_state_dict(data['weights'])
    def predict(history,commands):
        z = encode(history.expand(len(commands),-1,-1),commands)
        return net(((z-data['mean'])/data['std']).clamp(-6.,6.))*data['scale']
    return predict


@torch.no_grad()
def paired_errors(model,pairs):
    """Test the change due to a correction on identically started recordings."""
    from .clock_report import compare,response_change
    from .replay import recordings
    torch.set_num_threads(1)
    predict = restore(model)
    errors = []
    for base,panel in pairs:
        for a,b in zip(recordings(base),recordings(panel),strict=True):
            compare(a,b)
            event = b['clock_event']
            if not event or 'response' not in event:
                continue
            i = event['tick']
            # Use only the four observations through the decision.
            sensors = a['sensors'][i-3:i+1]
            history = torch.stack((-sensors[:,6],sensors[:,7],sensors[:,2],
                                   a['timing'][i-3:i+1,4]),1)
            commands = torch.stack((a['applied'][i,:3],b['applied'][i,:3]))
            pred = predict(history,commands[:,None].expand(-1,STEPS,-1))
            measured = response_change(a,b,event)
            truth = torch.tensor([measured['observed_'+k] for k in ('pitch_rad','yaw_rad','travel_m')])
            errors.append(torch.stack((torch.tensor(event['response']),pred[1]-pred[0]))-truth)
    values = torch.stack(errors)
    print(len(values),'paired changes, logged and alternative MAE',values.abs().mean(0).tolist(),
          'bias',values.mean(0).tolist())


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path,help='Training sequences or model for paired evaluation')
    parser.add_argument('out',type=Path,nargs='?')
    parser.add_argument('--pair',type=Path,nargs=2,action='append')
    parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    parser.add_argument('--feedback',action='store_true',help='Predict from observation history and the first request only')
    args = parser.parse_args()
    if args.pair and not args.out:
        paired_errors(args.source,args.pair)
    elif args.out and not args.pair:
        train(args.source,args.out,args.device,args.feedback)
    else:
        parser.error('Choose a training output or paired evaluation panels')
