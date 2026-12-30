"""Fit only motor dynamics. Score on complete held-out Unreal episodes."""
import argparse
import copy
import json
from pathlib import Path
import numpy as np
import torch

from interception import rotate
from motor_dynamics import Dynamics,motor_state
from pilot import Pilot
from refinement import fin_step
from train_joint_intercept import labels
from open_water import digest
from score_tracker import first_touches

H = 50


def nominal(net,state,commands):
    # Vectorized equivalent of passage.rollout with time-varying requests,
    # including transitions into and out of glide and pectoral strokes.
    v = state[:,0]
    w,m = state[:,4:6],state[:,7:9]
    thrust,fin,side = state[:,9:12].unbind(1)
    angle = torch.zeros_like(w)
    vectors = []
    for cmd in commands.unbind(1):
        _,_,drive,glide,sway = cmd.unbind(1)
        u = net.swim(torch.stack((v,drive,thrust),1)).flatten().clamp(-1,1)*(1-glide)
        thrust = .57375*thrust+.42625*u
        v = v+.05*(2.1*thrust-v*(.55+.7*v.abs()))/.9
        aim = cmd[:,:2]/net.gain[1:]
        w = w*net.a[1:]+m*net.b[1:]+aim*net.c[1:]
        m = .57375*m+.42625*aim
        angle = angle+.05*w
        p,y = angle.unbind(1)
        fin,side = fin_step(fin,side,sway)
        vectors.append(torch.stack((v*p.cos()*y.cos()-side*y.sin(),
                                    v*p.cos()*y.sin()+side*y.cos(),v*p.sin()),1))
    return (.05*torch.stack(vectors,1)).cumsum(1)


def windows(rows,truth,pilot):
    pilot.reset()
    rot = np.eye(3)
    last = None
    fin = side = 0.
    states,commands,frames = [],[],[]
    for row in rows:
        s = row['sensors']
        gyro = np.array(s[5:8])
        if last is not None:
            rot = rot@rotate(.025*(gyro+last))
        last = gyro
        frames.append(rot)
        states.append(motor_state(pilot,s[11],(fin,side)))
        sway = row.get('sway',(row.get('sidestep') or {}).get('demand',0.))
        fin,side = fin_step(fin,side,sway)
        pitch,yaw = row['command']
        speed = 0. if row['glide'] else row['speed']
        commands.append([pitch,yaw,speed,float(row['glide']),sway])
        pilot.command(s,[speed,0.,pitch,yaw],glide=row['glide'])
    for i in range(0,len(rows)-H+1,2):
        displacement = (truth[i+1:i+H+1]-truth[i])@frames[i]
        yield states[i],torch.tensor(commands[i:i+H]),torch.tensor(displacement,dtype=torch.float32)


def data(root,pilot,source):
    spec = json.loads((root/'experiment.json').read_text())
    if spec['source']!=source:
        raise ValueError('Incompatible pilot')
    table = labels(root,spec)
    events = first_touches((root/'worker-8.log').read_text(errors='replace'))
    result = [[],[],[]]
    for i,(seed,path,_) in enumerate(spec['tasks']):
        if path=='motor':
            rows = json.loads((root/f'{seed}-motor.json').read_text())
        else:
            rows = json.loads((root/f'{seed}-joint.json').read_text())['diagnostic']
            rows = rows[:next((j for j,r in enumerate(rows) if r['ack'] in events),len(rows))]
        acks = [r['ack'] for r in rows]
        if not np.all(np.diff(acks)==2):
            raise ValueError('Discontinuous commands')
        truth = np.stack([table[a][0] for a in acks+[acks[-1]+2]])
        split = 2 if i%6==0 else 1 if i%6==1 else 0
        result[split].extend(windows(rows,truth,pilot))
    return result,[s for s,_,_ in spec['tasks']]


def pack(rows,body):
    s,u,y = [torch.stack(v).float() for v in zip(*rows)]
    return s,u,nominal(body,s,u).detach(),y


def errors(model,group):
    s,u,base,y = group
    with torch.no_grad():
        def metric(p):
            return (p-y).norm(dim=-1).mean(0)[[9,19,39,49]].tolist()
        return dict(windows=len(s),original=metric(base),learned=metric(model(s,u,base)))


def fit(checkpoint,out,roots):
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(813)
    torch.set_num_threads(2)
    source = digest(checkpoint)
    body = torch.load(checkpoint,weights_only=True,map_location='cpu')['body']
    pilot = Pilot(body)
    pilot.net.requires_grad_(False)
    sets = [data(r,pilot,source) for r in roots]
    splits = [pack(sum((s[i] for s,_ in sets),[]),pilot.net) for i in range(3)]
    s,u,base,y = splits[0]
    model = Dynamics()
    opt = torch.optim.AdamW(model.parameters(),lr=.003)
    best = float('inf')
    def loss(pred,truth):
        e = pred-truth
        return e.square().mean()+60*torch.diff(e,dim=1).square().mean()
    for epoch in range(45):
        for idx in torch.randperm(len(s)).split(128):
            opt.zero_grad()
            err = loss(model(s[idx],u[idx],base[idx]),y[idx])
            err.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
        with torch.no_grad():
            score = loss(model(*splits[1][:3]),splits[1][-1]).item()
            if score<best:
                best,weights,step = score,copy.deepcopy(model.state_dict()),epoch+1
    model.load_state_dict(weights)
    meta = dict(source=source,seeds=sum((k for _,k in sets),[]),epoch=step,
                train=len(s),validation=len(splits[1][0]),test=errors(model,splits[2]),
                by_source={r.name:errors(model,pack(s[2],pilot.net)) for r,(s,_) in zip(roots,sets)})
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(meta['test'],flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    fit(**vars(p.parse_args()))
