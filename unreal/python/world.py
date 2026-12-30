"""Shared multi-step visual dynamics and receding horizon control."""
import torch
from retina import Retina,coarse
import matched_retina
from object_memory import Lead,LONG
from torch import nn
from torch.nn import functional as F

HORIZON = 12
SPEEDS = (1.6, .8, 0., -.9)
# Pitch and yaw corrections (radians per second).
OFFSETS = [(0.,0.),(.16,0.),(-.16,0.),(0.,.20),(0.,-.20),
           (.12,.15),(.12,-.15),(-.12,.15),(-.12,-.15)]


def center_surround(images):
    """Independent grayscale eyes, luminance in [0,1]."""
    surround = F.avg_pool2d(images,7,1,3,count_include_pad=False)
    delta = images-surround
    # Weber-like gain with a dark floor, soft dead band and bounded response.
    signal = delta.sign()*F.relu(delta.abs()-2/255)
    return torch.tanh(signal/(.06+.22*surround))


class VisualLoop(nn.Module):
    def __init__(self):
        super().__init__()
        self.position = nn.Parameter(.03*torch.randn(16,16))
        self.contrast = nn.Conv2d(4,16,3,stride=2,padding=1,bias=False)
        self.motion = nn.Linear(2,16,bias=False)
        self.block = nn.TransformerEncoderLayer(16,4,48,dropout=0.,
                                                 batch_first=True,norm_first=True)
        self.read = nn.Linear(256,48,bias=False)
        self.gate = nn.Parameter(torch.zeros(()))

    def forward(self,features,images,passes):
        x = F.avg_pool2d(features,2).flatten(2).transpose(1,2)+self.position
        local = center_surround(images[:,:2])
        on_off = torch.cat((F.relu(local),F.relu(-local)),1)
        evidence = self.contrast(on_off)
        x = x+F.avg_pool2d(evidence,4).flatten(2).transpose(1,2)
        if images.shape[1]==4:
            delta = images[:,:2]-images[:,2:]
            x = x+self.motion(F.avg_pool2d(delta,8).flatten(2).transpose(1,2))
        for _ in range(passes):
            x = self.block(x)
        return .25*self.gate.tanh()*self.read(x.flatten(1)).tanh()


class World(nn.Module):
    def __init__(self):
        super().__init__()
        self.register_buffer("scale",torch.tensor([20.,20.]+[10.]*3+[2.]*3+[5e-5]*3+[1.]*4))
        self.vision = nn.Sequential(nn.Conv2d(2,12,5,2,2),nn.SiLU(),
                                    nn.Conv2d(12,16,3,2,1),nn.SiLU(),nn.Flatten(),
                                    nn.Linear(1024,48),nn.Tanh())
        self.fusion = nn.Sequential(nn.Linear(63,64),nn.Tanh())
        self.cell = nn.GRUCell(2,64)
        # Future stereo, angular rates, progress, collision and arrival.
        self.outputs = nn.Linear(64,38)
        with torch.no_grad():
            self.outputs.bias[-2:] = -5

        self.loop = VisualLoop()
        self.passes = 2
        self.drive = nn.Linear(1,64,bias=False)
        nn.init.zeros_(self.drive.weight)

        self.retina = None
        self.matched = False
        self.eye_encoder = None
        self.lead = None
        self.horizon = HORIZON

    def restore(self,state):
        if "retina.combine.0.weight" in state and self.retina is None:
            self.retina = Retina()
        if "eye_encoder.weight" in state and self.eye_encoder is None:
            self.eye_encoder = nn.Linear(4,48,bias=False)
        if "lead.inject.weight" in state and self.lead is None:
            self.lead = Lead()
            self.horizon = LONG
        legacy = "loop.gate" not in state
        if legacy:
            state = dict(state)
            state.update({k:v for k,v in self.state_dict().items()
                          if k.startswith(("loop.","drive."))})
        self.load_state_dict(state)
        return legacy

    def visual_embedding(self,eyes):
        detail = None
        if eyes.ndim==3:
            if self.retina is not None:
                detail = matched_retina.detail(self.retina, eyes) if self.matched else self.retina(eyes)
            eyes = matched_retina.coarse(eyes) if self.matched else coarse(eyes)
        maps = self.vision[:4](eyes[:,:2])
        if detail is not None:
            maps = maps+detail
        embedding = self.vision[4:](maps)
        if self.passes:
            embedding = embedding+self.loop(maps,eyes,self.passes)
        return embedding

    def encode(self,eyes,sensors,embedding=None):
        if embedding is None:
            embedding = self.visual_embedding(eyes)
        if sensors.shape[-1]>=19 and self.eye_encoder is not None:
            embedding = embedding+self.eye_encoder(sensors[:,15:19]/32.)
        if self.lead is not None and sensors.shape[-1]==26:
            embedding = embedding+self.lead.inject(sensors[:,19:])*sensors[:,23:24]
        return self.fusion(torch.cat((embedding,sensors[:,:15]/self.scale),-1))

    def rollout_states(self,h,commands):
        """Hidden state after each command, in [swims, ticks, 64] order.

        These states predict physical consequences. A separate learned
        transition translates them into the student's observation memory.
        Preserve the order of floating point operations on each path so
        existing trained planners still reach the same decisions.
        """
        if torch.is_inference_mode_enabled() and commands.shape[-1]==3:
            # Batch the independent projections, keeping the GRU recurrence.
            drives = self.drive(commands[:,:,2:]-1.6)
            states = []
            for act,d in zip((commands[:,:,:2]/2).unbind(1),drives.unbind(1)):
                h = self.cell(act,h+d)
                states.append(h)
            return torch.stack(states,1)
        states = []
        for act in commands.unbind(1):
            if act.shape[1]==3:
                h = h + self.drive(act[:,2:]-1.6)
            h = self.cell(act[:,:2]/2,h)
            states.append(h)
        return torch.stack(states,1)

    def imagine(self,h,commands):
        states = self.rollout_states(h,commands)
        if torch.is_inference_mode_enabled() and commands.shape[-1]==3:
            return self.outputs(states)
        return torch.stack([self.outputs(state) for state in states.unbind(1)],1)


def fit(model,opt,samples):
    eyes,sensors,commands,targets,mask = (torch.stack(a) for a in zip(*samples))
    pred = model.imagine(model.encode(eyes,sensors),commands)
    visual = (pred[:,:,:32]-targets[:,:,:32]).square().mean(-1)
    angular = (pred[:,:,32:35]-targets[:,:,32:35]).square().mean(-1)
    progress = (pred[:,:,35]-targets[:,:,35]).square()
    events = F.binary_cross_entropy_with_logits(pred[:,:,36:],targets[:,:,36:38],
                pos_weight=pred.new_tensor([12.,8.]),reduction="none").sum(-1)
    loss = ((visual + angular + progress + events)*mask).sum()/mask.sum()
    if model.lead is not None and targets.shape[-1]==43:
        loss = loss+.15*model.lead.loss(sensors[:,19:],targets,mask)
    opt.zero_grad()
    loss.backward()
    nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
    opt.step()
    return loss.item()


def target(eyes,sensors,delta,hit,arrived):
    return torch.cat((F.avg_pool2d(eyes,8).flatten(),sensors[5:8]/2,
                      torch.tensor([delta/.08,float(hit),float(arrived)])))


@torch.no_grad()
def plan(model,eyes,sensors,base,previous,updates,drift=None,with_risk=False,
         speed=None,explore=None,passages=None,timing=None,embedding=None,precompute=False,glide=False):
    # Only the first action of the winning trajectory is executed.
    if glide and (speed is None or passages is None):
        raise ValueError('Glide requires joint drive and stereo passages')
    n = len(eyes)
    offsets = base.new_tensor(OFFSETS)
    count = len(offsets)
    steps = base.shape[1]
    fade = torch.linspace(1.,.35,steps)
    paths = base[:,None] + offsets[None,:,None]*fade[None,None,:,None]
    paths = paths.clamp(-base.new_tensor([650/420,820/440]),base.new_tensor([650/420,820/440]))
    # Bound accumulated deviation from the route so a persistent model bias
    # cannot turn a small preference into a full spin.
    if drift is not None:
        bounds = base.new_tensor([.035,.065])
        total = drift[:,None,None]+.05*(paths-base[:,None]).cumsum(2)
        clipped = total.clamp(-bounds,bounds)
        changes = torch.diff(clipped,dim=2,prepend=drift[:,None,None].expand(-1,count,1,-1))
        paths = base[:,None]+changes/.05
    if speed is not None:
        # Compare every turn at each requested velocity. A brake is a closed
        # loop zero-speed request, so the pilot can use opposing thrust.
        velocities = base.new_tensor(SPEEDS)
        drives = velocities[None,:,None].expand(n,-1,steps).clone()
        # Model a short stop followed by a slow approach. Retreat needs more
        # time to overcome forward inertia. Replan after one tick in all cases.
        drives[:,2,8:] = .8
        drives[:,3,20:] = 0.
        if glide:
            from glide import candidates, rollout, timing_cost
            drives = torch.cat((drives,candidates(passages,drives)[:,None]),1)
            prepared = [rollout(route,drives[i],count) for i,route in enumerate(passages)]
        modes = drives.size(1)
        paths = paths.repeat(1,modes,1,1)
        commands = torch.cat((paths,drives.repeat_interleave(count,1).unsqueeze(-1)),3)
    else:
        commands = paths
    speed_job = None
    if precompute and not glide and speed is not None and n==1 and passages is not None and torch.is_inference_mode_enabled():
        import control_fast as fast
        from drive_response import responses
        speed_job = fast.submit(id(commands),responses,passages[0].pilot,passages[0].thrust,commands[0,:,:,2])
    h = model.encode(eyes,sensors) if embedding is None else model.encode(eyes,sensors,embedding)
    h = h.repeat_interleave(paths.size(1),0)
    p = model.imagine(h,commands.flatten(0,1)).view(n,paths.size(1),steps,-1)
    def value(pred, shift):
        hit,win = (pred[...,36:]-shift).sigmoid().unbind(-1)
        live = (1-hit)*(1-win)
        survival = torch.cat((torch.ones_like(live[:,:,:1]),live[:,:,:-1].cumprod(2)),2)
        reward = pred[...,35].clamp(-1.5,1.5) - 24*hit + 28*win
        return (reward*survival*torch.pow(.96,torch.arange(steps))).sum(-1)
    if speed is None:
        score = value(p,0.)
    else:
        # Keep the established heading preference. For the incremental
        # benefit of changing speed, undo the event loss's positive weights.
        corrected = value(p,p.new_tensor([12.,8.]).log())
        cruise = value(p[:,:count],0.)
        score = corrected+(cruise-corrected[:,:count]).repeat(1,modes)
    # Stay near the trained route until real trajectories support corrections.
    delta = paths[:,:,0]-base[:,:1]
    cost = 2.5*delta.square().sum(-1)+1.5*(delta-previous[:,None]).square().sum(-1)
    score = score*min(1.,updates/100.) - cost
    if model.lead is not None and sensors.shape[-1]==26:
        score = score+2.*model.lead.alignment(sensors[:,19:],paths)
    if speed is not None:
        # Timed climb and dive skills assume cruise. Charge half of the
        # discounted foregone distance in the progress head's 8 cm units.
        # Cap the cost so a projected collision can still justify retreat.
        discount = .96**torch.arange(steps)
        loss = ((1.6-drives)*discount).sum(2)*(.5*.05/.08)
        penalty = loss.clamp_max(7.) + .3*(drives[:,:,0]-speed[:,None]).abs()
        score = score.view(n,modes,count)-penalty[:,:,None]
        if timing:
            for i,controller in enumerate(timing):
                if controller is not None and controller.cost is not None:
                    # Replace the cruise prior. Retain predicted collisions and
                    # apply spatial clearance constraints after timing preferences.
                    costs = score.new_tensor(controller.cost)
                    if glide and costs.numel()==4:
                        costs = timing_cost(costs,prepared[i][::count])
                    if costs.numel()!=modes:
                        raise ValueError('Expected one timing cost per drive mode')
                    score[i] += penalty[i,:,None]-costs[:,None]
        if explore is not None:
            allowed = (explore[:,None]<0) | (explore[:,None]==torch.arange(modes))
            score = score.masked_fill(~allowed[:,:,None],-torch.inf)
        if passages is not None:
            if glide:
                score = torch.stack([route.adjust(commands[i],score[i].flatten(),prepared[i]).view_as(score[i])
                                     for i,route in enumerate(passages)])
            elif speed_job is not None:
                speeds,_ = fast.join(id(commands),speed_job)
                score = passages[0].adjust(commands[0],score[0].flatten(),speeds).view_as(score)
            else:
                score = torch.stack([route.adjust(commands[i],score[i].flatten()).view_as(score[i])
                                     for i,route in enumerate(passages)])
        # Retain one score per heading for escape direction and shadow metrics.
        score,drive = score.max(1)
    idx = score.argmax(1)
    selected = idx if speed is None else idx+count*drive[torch.arange(n),idx]
    request = commands[torch.arange(n),selected,0]
    if glide:
        passive = (selected>=count*len(SPEEDS)).to(request.dtype)
        request = torch.cat((request,passive[:,None]),1)
    result = request,idx,score
    if with_risk:
        logits = p[torch.arange(n),selected,:,36]
        return (*result,torch.stack((contact_hazard(logits[:,:6]),contact_hazard(logits)),1))
    return result


def contact_hazard(logits):
    # The event head uses 12x positive weighting. Undo that odds shift and
    # sum negative log survival for ranking, not calibrated probabilities.
    return F.softplus(logits-logits.new_tensor(12.).log()).sum(-1)


def allow_pursuit(original,proposed):
    # A turn must be no worse over both the next 300 ms and the full path.
    # Favor the current route on nonfinite predictions or ties at high risk.
    near = proposed[...,0]<=original[...,0]
    full = proposed[...,1]<=original[...,1]
    finite = torch.isfinite(original).all(-1)&torch.isfinite(proposed).all(-1)
    return finite&near&full&(proposed[...,1]<.25)


@torch.no_grad()
def guarded_plan(model,eyes,sensors,base,proposal,previous,updates,drift,speed=None):
    # Preserve planning exactly when a fish has no visual turn to propose.
    ordinary = plan(model,eyes,sensors,base,previous,updates,drift,with_risk=True,speed=speed)
    changed = (proposal-base).abs().amax((1,2))>1e-6
    if not changed.any():
        return (*ordinary[:3],base,changed,ordinary[3],ordinary[3])
    guided = plan(model,eyes,sensors,proposal,previous,updates,drift,with_risk=True,speed=speed)
    accept = changed & allow_pursuit(ordinary[3],guided[3])
    action = torch.where(accept[:,None],guided[0],ordinary[0])
    index = torch.where(accept,guided[1],ordinary[1])
    score = torch.where(accept[:,None],guided[2],ordinary[2])
    chosen = torch.where(accept[:,None,None],proposal,base)
    return action,index,score,chosen,accept,ordinary[3],guided[3]


def joint_rollout(passage,target):
    """2.5 s fish trajectories in current body coordinates for moving goals.

    Probe multiple aim points and drive schedules. The ordinary world model
    still selects the next motor request subject to map and recovery costs.
    """
    from passage import rollout
    from glide import passive_trace
    from joint_intercept import STEPS
    if target.shape!=(STEPS,3):
        raise ValueError('Expected 50 synchronized target positions')
    xyz = torch.as_tensor(target[4::5],dtype=torch.float32)
    x,y,z = xyz.unbind(1)
    angles = torch.stack((torch.atan2(z,torch.hypot(x,y)),torch.atan2(y,x)),1)
    tick = torch.arange(STEPS)
    decay = torch.exp(-tick*.16)
    rates = (angles[:,None]*3.8*decay[None,:,None]).clamp(-1.5,1.5)
    drives = torch.full((4,STEPS),1.6)
    drives[1,:8] = .8
    drives[2,:8] = 0.
    drives[3,:8] = -.9
    pilot = passage.pilot
    from drive_response import prepared_response
    speed = prepared_response(passage,drives,0)
    passive = passive_trace(pilot,passage.thrust,STEPS)
    speed = torch.cat((speed,speed.new_tensor(passive)[None]))
    # Do not evict the short-horizon planner's angular response cache.
    from copy import copy
    proxy = copy(pilot)
    if hasattr(pilot,'joint_response'):
        proxy.response_steps,proxy.response = STEPS,pilot.joint_response
    paths,_ = rollout(rates.repeat(len(speed),1,1),proxy,passage.thrust,passage.sway,
                      speed.repeat_interleave(len(angles),0))
    pilot.joint_response = proxy.response
    if getattr(passage,'dynamics',None) is not None:
        from motor_dynamics import correct
        paths = correct(passage.dynamics,passage,rates,drives,paths)
    return paths.detach().numpy()
