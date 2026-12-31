"""Three causal streams for the target, painted mark and swimmer."""
import argparse
from pathlib import Path
import json
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .policy import DT


def channels(sight,timing,motion,sensors,trace,orbit,normal):
    # All inputs are current or older sensor-derived measurements. Pursuit's
    # seven forecast samples run from now to three seconds ahead.
    object_x = torch.cat((sight,timing[...,3:4],motion.flatten(-2),trace[...,:4]),-1)
    paint_x = torch.cat((timing[...,:3],timing[...,6:],trace[...,4:],orbit,normal),-1)
    body_x = torch.cat((sensors[...,2:],timing[...,4:5]),-1)
    return torch.cat((object_x,paint_x,body_x),-1).float()


def context(t):
    return [t.get(k) or 0. for k in ('radial','center_error','lost_s','side','rate',
            'sigma','confidence','window_s','width_s','phase_time')]


def sequence(e):
    n = len(e['x'])
    outer = e.get('outer',e.get('early_outer',[]))
    outer = list(outer)+[{}]*(n-len(outer))
    general = e.get('general',e.get('early_general',[]))
    normal = [v[2] or [0.]*3 for v in general]+[[0.]*3]*(n-len(general))
    return channels(e['sight'],e['timing'],e['motion'],e['sensors'][:n],
                    torch.tensor([context(t) for t in outer]),e.get('orbit',torch.zeros(n,3)),
                    torch.tensor(normal))


def collect(root,manifest,out):
    from .outer_audit import worker_log
    from .replay import recordings
    from propulsion_report import events
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    panels = sorted({r['panel'] for r in json.loads(manifest.read_text())})
    rows = []
    for j,name in enumerate(panels):
        p = root/name
        state,_,labels,_ = events(worker_log(p))
        with torch.serialization.safe_globals([np._core.multiarray.scalar,np.dtype,
                np.dtypes.Float64DType,np.dtypes.Float32DType,np.dtypes.Int64DType]):
            swims = recordings(p)
        for e in swims:
            timeout = e['terminal']=='timeout'
            if not e['task'].get('shape_panel') or (timeout and 'mentor' not in e):
                continue
            x = sequence(e)
            if x.shape!=(len(e['ack']),81) or not x.isfinite().all():
                raise ValueError((name,x.shape))
            keys = e['ack'].tolist()
            pos = torch.tensor(np.stack([labels[k][3:6] for k in keys]),dtype=torch.float32)/100
            mark = torch.tensor(np.stack([state[k][:3] for k in keys]),dtype=torch.float32)
            n = len(keys)
            trace = e.get('outer',e.get('early_outer',[]))
            wait = torch.tensor([float(t.get('holding',False)) for t in trace]+[0.]*(n-len(trace)))
            hit = float(e['terminal']=='paint')
            # Negative log-time is a sentinel for a censored swim. Keep
            # recovery commands and motion labels but no invented contact.
            time_label = torch.full((n,),-1.) if timeout else (torch.arange(n,0,-1)*DT).log1p()
            angle = 0. if timeout else e['error_deg']/30.
            if 'recurrent_sha256' in e and 'mentor' not in e:
                raise ValueError('Recurrent demonstrations need independent mentor commands')
            y = torch.cat((e.get('mentor',e['proposed'])[:,:3],wait[:,None],torch.full((n,1),hit),
                           torch.full((n,1),angle),time_label[:,None]),1)
            for horizon in (10,20):
                future = torch.arange(n)+horizon
                valid = future<n
                idx = future.clamp_max(n-1)
                y = torch.cat((y,(pos[idx]-pos)[:,1:],mark[idx],valid[:,None]),1)
            rows.append(dict(seed=e['seed'],period=e['task']['spin'][0],shape=e['task']['lesson'],
                             arm=e['arm'],x=x,y=y,valid=~e['forced'].bool()))
        if j%25==0:
            print(j,name,len(rows),flush=True)
    print(len(rows),sum(len(r['x']) for r in rows),flush=True)
    torch.save(rows,out)


class SwimMemory(nn.Module):
    def __init__(self,split=True):
        super().__init__()
        self.split = split
        self.sizes = (23,44,14) if split else (81,)
        units = (64,64,32) if split else (128,)
        self.cells = nn.ModuleList(nn.GRU(size,h,batch_first=True)
                                   for size,h in zip(self.sizes,units))
        self.fusion = nn.Sequential(nn.Linear(sum(units),128),nn.SiLU(),
                                    nn.Linear(128,128),nn.SiLU())
        self.actor = nn.Linear(128,5)
        self.aux = nn.Linear(128,13)
        self.register_buffer('mean',torch.zeros(81))
        self.register_buffer('scale',torch.ones(81))

    def forward(self,x,hidden=None):
        z = ((x-self.mean)/self.scale).clamp(-6.,6.)
        if hidden is None:
            hidden = [None]*len(self.cells)
        memory = [cell(chunk,h) for cell,chunk,h in zip(
            self.cells,z.split(self.sizes,dim=-1),hidden,strict=True)]
        feature = self.fusion(torch.cat([m[0] for m in memory],-1))
        pitch,yaw,go,hold,logit = self.actor(feature).unbind(-1)
        speed = torch.lerp(go,hold,logit.sigmoid())
        action = torch.stack((pitch,yaw,speed,logit),-1)
        return action,self.aux(feature),tuple(m[1] for m in memory)


def load(path,split):
    from .benchmark import fingerprint
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['split']!=split or data['dt']!=DT:
        raise ValueError('Incompatible recurrent policy')
    net = SwimMemory(split)
    net.load_state_dict(data['weights'])
    net.sha256 = fingerprint(path)
    return net.eval().requires_grad_(False)


class Control:
    def __init__(self,net):
        self.net = net
        self.hidden = None

    def step(self,sight,timing,motion,sensors,pace,pursuit):
        correction = pace.correction
        t = correction.trace[-1] if correction is not None else {}
        normal = correction.diagnostics[-1][2] if correction is not None else None
        orbit = pursuit.ring_track.log[-1] if pursuit.ring_track is not None else (0.,0.,0.)
        x = channels(sight,timing,motion,sensors,sight.new_tensor(context(t)),
                     sight.new_tensor(orbit),sight.new_tensor(normal or [0.]*3))
        action,aux,self.hidden = self.net(x[None,None],self.hidden)
        return action[0,0,:3],aux[0,0,0]


def objective(action,aux,y,valid):
    def bce(a,b):
        return F.binary_cross_entropy_with_logits(a,b,reduction='none')
    act = F.smooth_l1_loss(action[...,:3],y[...,:3],beta=.1,reduction='none').sum(-1)
    act = act+.12*bce(action[...,3],y[...,3])
    # Learn perception and contact outcomes on misses, emphasize successful
    # demonstrations for the control heads. Never imitate escape overrides.
    aux_loss = .1*bce(aux[...,0],y[...,4])+.06*F.smooth_l1_loss(
        aux[...,1:3],y[...,5:7],reduction='none').sum(-1)*(y[...,6]>=0)
    for j in (0,1):
        label = y[...,7+j*6:12+j*6]
        future = aux[...,3+j*5:8+j*5]
        aux_loss = aux_loss+.12*(label-future).square().sum(-1)*y[...,12+j*6]
    return ((act*(.25+.75*y[...,4])+aux_loss)*valid).sum()/valid.sum().clamp_min(1)


def partition(rows):
    test = [r for r in rows if r['period'] in (1.1,6.8,22.1)]
    held = {r['seed']%(61<<22) for r in test}
    train = [r for r in rows if r['seed']%(61<<22) not in held]
    if not train or not test:
        raise ValueError('Need independent training and held-out swims')
    return train,test


@torch.no_grad()
def evaluate(model,rows,device):
    errors = []
    for row in rows:
        x,y = row['x'].float().to(device),row['y'].float().to(device)
        a,p,_ = model(x[None])
        good = row['valid'].to(device)
        if not good.any():
            continue
        mae = (a[0,good,:3]-y[good,:3]).abs().mean(0)
        v = y[:,18].bool()
        center = (p[0,v,8:10]-y[v,13:15]).norm(dim=1).mean()
        paint = F.cosine_similarity(p[0,v,10:13],y[v,15:18],dim=-1).clamp(-1,1).acos().mean()
        errors.append(torch.cat((mae,center[None],paint[None]*180/torch.pi)))
    return torch.stack(errors).mean(0).tolist()


def train(source,out,device,steps,split):
    if out.exists() or steps<1:
        raise ValueError('Need a fresh checkpoint and positive step count')
    torch.set_num_threads(1)
    torch.manual_seed(34225)
    train_rows,test = partition(torch.load(source,weights_only=True,map_location='cpu'))
    print('Device',torch.cuda.get_device_name() if device=='cuda' else device,
          'training',len(train_rows),'held',len(test),flush=True)
    model = SwimMemory(split).to(device)
    lengths = torch.tensor([len(r['x']) for r in train_rows],device=device)
    starts = lengths.cumsum(0)-lengths
    x,y,valid = [torch.cat([r[k] for r in train_rows]).to(device) for k in ('x','y','valid')]
    x,y = x.float(),y.float()
    model.mean.copy_(x.mean(0))
    model.scale.copy_(x.std(0).clamp_min(.02))
    opt = torch.optim.AdamW(model.parameters(),lr=.0025,weight_decay=.015)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00012)
    batch,window = 48,128
    positions = torch.arange(window,device=device)
    rng = torch.Generator(device=device).manual_seed(5631)
    for i in range(steps):
        ids = torch.randint(len(lengths),(batch,),device=device,generator=rng)
        size = lengths[ids]
        u = torch.rand(batch,device=device,generator=rng)
        begin = (u*(size-window+1).clamp_min(1)).long()
        begin[:batch//3] = (size[:batch//3]-window).clamp_min(0)
        local = begin[:,None]+positions
        t = starts[ids,None]+torch.minimum(local,size[:,None]-1)
        mask = valid[t] & (local<size[:,None]) & ((begin[:,None]==0)|(positions>=16))
        a,p,_ = model(x[t])
        loss = objective(a,p,y[t],mask)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        sched.step()
        if i%250==0 or i+1==steps:
            print(i+1,float(loss.detach()),flush=True)
    scores = evaluate(model.eval(),test,device)
    print('held pitch yaw speed center_m paint_deg',scores,flush=True)
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=model.cpu().state_dict(),split=split,steps=steps,dt=DT,
                    scores=scores,seeds=sorted({r['seed']%(61<<22) for r in train_rows})),out)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('manifest',type=Path)
    parser.add_argument('out',type=Path,nargs='?')
    parser.add_argument('--train',choices=['split','single'])
    parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    parser.add_argument('--steps',type=int,default=1800)
    args = parser.parse_args()
    if args.train:
        train(args.root,args.manifest,args.device,args.steps,args.train=='split')
    else:
        collect(args.root,args.manifest,args.out)
