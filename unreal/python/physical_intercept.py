"""Predict a first collision with the visually estimated target surface."""
import numpy as np
import torch
from torch import nn

from joint_intercept import InterceptNet, History, STEPS, KNOTS


class ContactNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.forecast = InterceptNet().net
        self.surface = nn.Sequential(nn.Linear(8,24),nn.SiLU(),nn.Linear(24,12),nn.SiLU(),nn.Linear(12,1))

    def forward(self,x):
        return self.forecast(x).view(-1,len(KNOTS),3)

    def logits(self,delta,t,age,uncertainty,radius,ring):
        # Distance to a sphere or the nearest point of the torus tube.
        # All geometry is estimated by the stereo tracker at decision time.
        axial = delta[...,0]
        radial = delta[...,1:].norm(dim=-1)
        tube = torch.stack((axial,radial-.78*radius),-1).norm(dim=-1)-.22*radius
        sphere = delta.norm(dim=-1)-radius
        margin = torch.where(ring>.5,tube,sphere)
        z = torch.stack(torch.broadcast_tensors(margin,axial,radial,t,age,uncertainty,radius,ring),-1)
        return self.surface(z).squeeze(-1)-5*margin


def interpolate(knots,start):
    pts = torch.cat((start[:,None],knots),1)
    h = torch.arange(1,STEPS+1)
    i = (h-1)//5
    return torch.lerp(pts[:,i],pts[:,i+1],((h-5*i)/5.)[None,:,None])


class ContactPlanner:
    def __init__(self,net):
        self.net = net
        self.reset()

    def reset(self):
        self.history = History()

    def apply(self,c,odom,passage):
        from world import joint_rollout
        p = c.meta
        selector = getattr(self,'selector',None)
        if selector is not None:
            p['selection'] = selector.step(p)
            p['selection_score'] = selector.score
        trace = getattr(self,'trace',None)
        context = trace.push(odom.x,p) if trace is not None else None
        timing = getattr(self,'timing',None)
        features = self.window.push(p,odom.x) if timing is not None else None
        memory = getattr(self,'memory',None)
        if memory is not None:
            memory.update(p)
        weight = memory.weight if memory is not None else 0.
        # Never mark a prediction as a measurement or reset its age.
        retained = weight>.12 and p.get('age',0)>.45
        if retained and c.goal is None:
            c.goal = memory.est[0].copy()
            p.update(goal=c.goal.tolist(),memory_only=True)
        # Don't feed memory-restored goals into the visible planner's history.
        # A tracker with no goal normally clears the history at this point.
        if retained and memory.gap_only and p.get('memory_only'):
            self.history.buf.clear()
            return
        x = self.history.push(p)
        if x is None or (p['age']>.45 and not retained) or c.objective!='pursuit':
            return
        x = torch.from_numpy(x)
        knots = self.net(x[None])
        start = x[:3]+x[3:6]*x[30]
        if features is not None and 'observation' in p:
            with torch.no_grad():
                knots = knots + timing(torch.from_numpy(features)[None])
            p.update(acceleration_xyz=features[54:57].tolist(),
                     relative_velocity=features[78:81].tolist())
        if weight:
            estimate = x.new_tensor(memory.est-[6.8,0.,0.])
            blend = 1. if retained else weight*(.65+.35*min(p['age']/.45,1.))
            knots = torch.lerp(knots,estimate[None,1:],blend)
            start = torch.lerp(start,estimate[0],blend)
            p['memory_blend'] = blend
        future = interpolate(knots,start[None])[0].detach().numpy()+[6.8,0.,0.]
        # Reuse the causal arc estimate at contact resolution. Preserve the
        # existing stereo range, short-horizon residual and gap-only memory.
        motion = getattr(getattr(self,'strategy',None),'prediction',None)
        if motion is not None:
            points,confidence = motion[:2]
            blend = confidence*np.linspace(.45,.95,STEPS)
            future[:,1:] += blend[:,None]*(points[:STEPS,1:]-future[:,1:])
            p['motion_blend'] = float(blend[-1])
        fish = joint_rollout(passage,(future-odom.x)@odom.R)@odom.R.T+odom.x
        proposal = fish
        if selector is not None and not selector.replan:
            # Keep past issued goals available through mode changes.
            context = None
        if context is not None:
            from replanned_motion import adjust
            fish = adjust(self.replan,context,odom.x,future,proposal)
        delta = torch.tensor(future[None]-fish,dtype=torch.float32)
        t = torch.arange(1,STEPS+1)*.05
        prob = self.net.logits(delta,t,x[30],x[32],x.new_tensor(c.radius),x.new_tensor(float(c.ring))).sigmoid()
        # First-contact probability guides selection. Keep a distance gradient
        # for unreachable targets and prefer earlier opportunities.
        gap = delta.norm(dim=-1)
        if c.ring:
            gap = torch.hypot(delta[...,0],delta[...,1:].norm(dim=-1)-.78*c.radius)
        phase = None
        if timing is not None:
            from lead_timing import encounter
            gap,phase = encounter(delta,c.radius,c.ring)
        score = gap+.05*t-.55*prob
        path,tick = divmod(int(score.argmin()),STEPS)
        aim = future[tick].copy()
        meeting = fish[path,tick].copy()
        if phase is not None:
            frac = float(phase[path,tick])
            if frac:
                aim += frac*(future[tick+1]-aim)
                meeting += frac*(fish[path,tick+1]-meeting)
            p['meeting_seconds'] = (tick+1+frac)*.05
        p.update(planned_fish=meeting.tolist(),planned_target=aim.tolist(),
                 fish_knots=fish[path,KNOTS-1].tolist())
        if c.ring:
            radial = meeting[1:]-aim[1:]
            aim[1:] += radial*.78*c.radius/max(.08,np.linalg.norm(radial))
        trust = min(1.,len(self.history.buf)/18)*max(0.,1-p['age']/.5)
        if weight:
            trust = max(trust,weight)
        c.goal += trust*(aim-c.goal)
        p.update(goal=c.goal.tolist(),contact_tick=tick+1,contact_path=path,
                 contact_score=float(prob[path,tick]),contact_margin=float(gap[path,tick]),
                 target_knots=(knots[0].detach().numpy()+[6.8,0.,0.]).tolist())
        if trace is not None:
            p['proposal_knots'] = proposal[path,KNOTS-1].tolist()
            p['replanned'] = context is not None
            trace.finish(p)


def load_contact(file):
    state = torch.load(file,map_location='cpu',weights_only=True)
    net = ContactNet()
    net.load_state_dict(state['weights'])
    return ContactPlanner(net.eval()),state['meta']
