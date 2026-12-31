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


def recovery_weights(e):
    """Prioritize steering disagreements and premature acceleration."""
    n = len(e['ack'])
    teacher,learner = e['mentor'],e['learner']
    use = e['use_learner']
    if (teacher.shape!=(n,3) or learner.shape!=(n,3) or use.shape!=(n,)
            or use.dtype!=torch.bool or not teacher.isfinite().all() or not learner.isfinite().all()):
        raise ValueError('Invalid recovery commands')
    if not torch.equal(e['proposed'][:,:3],torch.where(use[:,None],learner,teacher)):
        raise ValueError('Incorrect recovery labels')
    error = (teacher-learner).abs()
    early = (teacher[:,2]<.5)&(learner[:,2]>1.)
    return 1.+(error[:,:2].sum(1)*3+error[:,2]).clamp_max(2.)+early.float()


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
            row = dict(seed=e['seed'],period=e['task']['spin'][0],shape=e['task']['lesson'],
                       arm=e['arm'],x=x,y=y,valid=~e['forced'].bool())
            if e['arm']=='memory_collect':
                row['recovery'] = recovery_weights(e)
                row['parent'] = e['recurrent_sha256']
            rows.append(row)
        if j%25==0:
            print(j,name,len(rows),flush=True)
    print(len(rows),sum(len(r['x']) for r in rows),flush=True)
    torch.save(rows,out)


class SwimMemory(nn.Module):
    def __init__(self,split=True,frame='absolute'):
        super().__init__()
        if frame not in ('absolute','relative','servo'):
            raise ValueError('Unknown coordinate system')
        self.frame = frame
        self.split = split
        width = 81 if frame=='absolute' else 87
        self.sizes = (23,44,width-67) if split else (width,)
        units = (64,64,32) if split else (128,)
        self.cells = nn.ModuleList(nn.GRU(size,h,batch_first=True)
                                   for size,h in zip(self.sizes,units))
        self.fusion = nn.Sequential(nn.Linear(sum(units),128),nn.SiLU(),
                                    nn.Linear(128,128),nn.SiLU())
        self.actor = nn.Linear(128,5)
        self.aux = nn.Linear(128,13)
        self.register_buffer('mean',torch.zeros(width))
        self.register_buffer('scale',torch.ones(width))

    def forward(self,x,hidden=None):
        z = ((x-self.mean)/self.scale).clamp(-6.,6.)
        if hidden is None:
            hidden = [None]*len(self.cells)
        memory = [cell(chunk,h) for cell,chunk,h in zip(
            self.cells,z.split(self.sizes,dim=-1),hidden,strict=True)]
        feature = self.fusion(torch.cat([m[0] for m in memory],-1))
        pitch,yaw,go,hold,logit = self.actor(feature).unbind(-1)
        if self.frame=='servo':
            pitch,yaw = pitch+x[...,-2],yaw+x[...,-1]
        speed = torch.lerp(go,hold,logit.sigmoid())
        action = torch.stack((pitch,yaw,speed,logit),-1)
        return action,self.aux(feature),tuple(m[1] for m in memory)


def load(path,split,frame='absolute'):
    from .benchmark import fingerprint
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['split']!=split or data['dt']!=DT or data.get('frame','absolute')!=frame:
        raise ValueError('Incompatible recurrent policy')
    net = SwimMemory(split,frame)
    net.load_state_dict(data['weights'])
    net.sha256 = fingerprint(path)
    return net.eval().requires_grad_(False)


class Control:
    def __init__(self,net,collect_recovery=False):
        self.net = net
        self.hidden = None
        self.collect_recovery = collect_recovery
        self.approach = None
        self.tick = 0

    def choose(self,learner,mentor):
        # Keep both observers warm. At 20 Hz the learner controls 0.6 s
        # then the mentor has 1.45 s to correct the resulting trajectory.
        use = not self.collect_recovery or self.tick%41<12
        self.tick += 1
        return (learner if use else mentor),use

    def step(self,sight,timing,motion,sensors,pace,pursuit):
        correction = pace.correction
        t = correction.trace[-1] if correction is not None else {}
        normal = correction.diagnostics[-1][2] if correction is not None else None
        orbit = pursuit.ring_track.log[-1] if pursuit.ring_track is not None else (0.,0.,0.)
        x = channels(sight,timing,motion,sensors,sight.new_tensor(context(t)),
                     sight.new_tensor(orbit),sight.new_tensor(normal or [0.]*3))
        if self.net.frame!='absolute':
            from .relative_motion import pose,relative
            state = x.new_tensor(pose(pursuit.origin,pursuit.track))
            x = relative(torch.cat((x,state)))
        action,aux,self.hidden = self.net(x[None,None],self.hidden)
        if self.approach is not None:
            self.approach.observe(self.tick,x,aux[0,0,2],pace)
        return action[0,0,:3],aux[0,0,0]


def objective(action,aux,y,valid,recovery=None):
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
    weights = .25+.75*y[...,4]
    if recovery is not None:
        weights = torch.where(recovery>0,recovery,weights)
    return ((act*weights+aux_loss)*valid).sum()/valid.sum().clamp_min(1)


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


def check_recovery(rows,extra,parent):
    used = {r['seed']%(61<<22) for r in rows}
    if not extra or len({r['seed'] for r in extra})!=len(extra):
        raise ValueError('Need distinct recovery swims')
    for r in extra:
        if (r['period'] in (1.1,6.8,22.1) or r['seed']%(61<<22) in used
                or r['arm']!='memory_collect' or r.get('parent')!=parent
                or 'recovery' not in r):
            raise ValueError('Recovery set overlaps previous data or uses a different policy')


def train(source,out,device,steps,split,recovery=None,parent=None,seed=34225,frame='absolute'):
    if out.exists() or steps<1:
        raise ValueError('Need a fresh checkpoint and positive step count')
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    rows = torch.load(source,weights_only=True,map_location='cpu')
    train_rows,test = partition(rows)
    clean = len(train_rows)
    if (recovery is None)!=(parent is None):
        raise ValueError('Specify both recovery data and parent checkpoint')
    model = SwimMemory(split,frame)
    if recovery is not None:
        collector = load(parent,split)
        if frame=='absolute':
            model = collector.requires_grad_(True).train()
        extra = torch.load(recovery,weights_only=True,map_location='cpu')
        check_recovery(rows,extra,collector.sha256)
        train_rows.extend(extra)
        print('Recovery swims',len(extra),'seed',seed,flush=True)
    print('Device',torch.cuda.get_device_name() if device=='cuda' else device,
          'training',len(train_rows),'held',len(test),flush=True)
    model = model.to(device)
    lengths = torch.tensor([len(r['x']) for r in train_rows],device=device)
    starts = lengths.cumsum(0)-lengths
    x,y,valid = [torch.cat([r[k] for r in train_rows]).to(device) for k in ('x','y','valid')]
    x,y = x.float(),y.float()
    if x.shape[1]!=sum(model.sizes):
        raise ValueError('Training data does not match the requested frame')
    importance = None
    fine_tune = recovery is not None and frame=='absolute'
    if not fine_tune:
        model.mean.copy_(x.mean(0))
        model.scale.copy_(x.std(0).clamp_min(.02))
    if recovery is not None:
        importance = torch.cat([torch.zeros_like(r['valid'],dtype=torch.float32)
                                for r in train_rows[:clean]]+[r['recovery'] for r in extra]).to(device)
    opt = torch.optim.AdamW(model.parameters(),lr=.0004 if fine_tune else .0025,weight_decay=.015)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps,eta_min=.00012)
    batch,window = 48,128
    positions = torch.arange(window,device=device)
    rng = torch.Generator(device=device).manual_seed(5631+seed-34225)
    for i in range(steps):
        ids = torch.randint(clean,(batch,),device=device,generator=rng)
        if importance is not None:
            # One quarter of each batch, spread across final and random crops.
            ids[::4] = torch.randint(clean,len(lengths),(batch//4,),device=device,generator=rng)
        size = lengths[ids]
        u = torch.rand(batch,device=device,generator=rng)
        begin = (u*(size-window+1).clamp_min(1)).long()
        begin[:batch//3] = (size[:batch//3]-window).clamp_min(0)
        local = begin[:,None]+positions
        t = starts[ids,None]+torch.minimum(local,size[:,None]-1)
        mask = valid[t] & (local<size[:,None]) & ((begin[:,None]==0)|(positions>=16))
        a,p,_ = model(x[t])
        loss = objective(a,p,y[t],mask,None if importance is None else importance[t])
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
    torch.save(dict(weights=model.cpu().state_dict(),split=split,steps=steps,dt=DT,seed=seed,
                    parent=getattr(model,'sha256',None),recovery_swims=len(train_rows)-clean,frame=frame,
                    scores=scores,seeds=sorted({r['seed']%(61<<22) for r in train_rows})),out)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path)
    parser.add_argument('manifest',type=Path)
    parser.add_argument('out',type=Path,nargs='?')
    parser.add_argument('--train',choices=['split','single'])
    parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    parser.add_argument('--steps',type=int,default=1800)
    parser.add_argument('--recovery',type=Path)
    parser.add_argument('--parent',type=Path)
    parser.add_argument('--seed',type=int,default=34225)
    parser.add_argument('--frame',choices=['absolute','relative','servo'],default='absolute')
    args = parser.parse_args()
    if args.train:
        train(args.root,args.manifest,args.device,args.steps,args.train=='split',
              args.recovery,args.parent,args.seed,args.frame)
    else:
        collect(args.root,args.manifest,args.out)
