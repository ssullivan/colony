"""Low-rate sensor-only crossing planner and learned time to travel."""
import argparse
import hashlib
import copy
import json
from pathlib import Path
from collections import deque
import numpy as np
import torch
from torch import nn

DT = .05
HORIZON = 180
INTERVAL = 5


def features(delta,v,right,thrust):
    distance = np.linalg.norm(delta,axis=-1)
    direction = delta/np.maximum(distance[...,None],.05)
    return np.stack([distance,np.abs(direction@right),np.abs(direction[...,2]),
                     direction@v,np.full_like(distance,np.linalg.norm(v)),
                     np.full_like(distance,thrust)],axis=-1).astype('f')


class Arrival(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(6,32),nn.SiLU(),nn.Linear(32,16),nn.SiLU(),nn.Linear(16,1))

    def forward(self,x):
        return (x[...,0]+self.net(x).squeeze(-1)).clamp_min(.05)


def load_eta(file):
    ck = torch.load(file,map_location='cpu',weights_only=True)
    model = Arrival()
    model.load_state_dict(ck['weights'])
    return model.eval(),ck['meta']


def train(out,roots,resume=None):
    from train_physical_intercept import read_trial,episode
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(2)
    torch.manual_seed(129)
    groups = [[],[]]
    seeds,held = set(),[]
    parent = None
    counts = [0,0]
    if resume:
        model,source = load_eta(resume)
        origin = hashlib.sha256(resume.read_bytes()).hexdigest()
        seeds.update(source['seeds'])
        parent = source['timing']
    for root in roots:
        spec,table,events,log = read_trial(root)
        if parent is not None and parent!=spec['timing']:
            raise ValueError('Incompatible controller')
        parent = spec['timing']
        arms = ['timing']
        if resume:
            if spec.get('strategic')!=origin or spec.get('retarget'):
                raise ValueError('Need recorded swims from the original crossing planner')
            arms = ['strategic','committed'] if spec.get('commitment') else ['strategic']
        for j,(seed,path,shape) in enumerate(spec['tasks']):
            if seed in seeds:
                raise ValueError('Repeated training seed')
            seeds.add(seed)
            val = (j//3 if spec.get('crossings') else j)%5==0
            if val:
                held.append(seed)
            for arm in arms:
                counts[val] += 1
                rows,truth,hit,_ = episode(root,seed,shape,arm,table,events,log)
                end = hit or len(rows)
                body = np.array([r['viewpoint']['body'] for r in rows])
                for i in range(5,end-4,4):
                    times = np.arange(5,min(end-i,HORIZON)+1,5)
                    delta = truth[i+times,0]-truth[i,0]
                    v = (body[i]-body[i-5])/.25
                    x = features(delta,v,np.array(rows[i]['viewpoint']['right']),rows[i]['sensors'][11])
                    groups[val].append((x,times*DT))
    def pack(rows):
        return [torch.tensor(np.concatenate(t),dtype=torch.float32) for t in zip(*rows)]
    (x,y),(vx,vy) = map(pack,groups)
    if not resume:
        model = Arrival()
    opt = torch.optim.AdamW(model.parameters(),lr=.0006 if resume else .003)
    with torch.no_grad():
        initial = float((model(vx)-vy).abs().mean())
    model.train()
    best,weights,step = initial,copy.deepcopy(model.state_dict()),0
    for e in range(28):
        for idx in torch.randperm(len(x)).split(512):
            opt.zero_grad()
            loss = torch.nn.functional.smooth_l1_loss(model(x[idx]),y[idx],beta=.15)
            loss.backward()
            opt.step()
        with torch.no_grad():
            err = float((model(vx)-vy).abs().mean())
            if err<best:
                best,weights,step = err,copy.deepcopy(model.state_dict()),e+1
    slope = float((x[:,0]@y)/(x[:,0]@x[:,0]))
    meta = dict(seeds=sorted(seeds),validation=held,timing=parent,epoch=step,train=len(x),val=len(vx),
                constant_mae_s=float((vx[:,0]*slope-vy).abs().mean()),mae_s=best)
    if resume:
        model.load_state_dict(weights)
        with torch.no_grad():
            # Allow for optimistic travel on the faster observed approaches.
            residual = model(vx)-vy
            allowance = max(0.,float(torch.quantile(residual,.90)))
        meta.update(parent_eta=origin,previous_mae_s=initial,allowance_s=allowance,
                    fit_swims=counts[0],validation_swims=counts[1])
        print('Swims',counts,'initial MAE',initial,'allowance',allowance)
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(dict(meta=meta,weights=weights),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(len(x),len(vx),step,meta['constant_mae_s'],best)



# Fit an unknown transverse arc in the odometry frame. The world model
# remains available when a short/noisy arc cannot support extrapolation.
def orbit(obs,now,dense=False):
    if len(obs)<12 or now-obs[-1][0]>8 or obs[-1][0]-obs[0][0]<24:
        return None
    t = (np.array([i for i,_ in obs])-now)*DT
    xyz = np.stack([p for _,p in obs])
    z = xyz[:,1]+1j*xyz[:,2]
    if not dense:
        t,z = t[::2],z[::2]
    if np.std(z)<.19:
        return None
    # Solve complex radius, phase and center by linear least squares for
    # each angular velocity and acceleration. Compare residuals, not IDs.
    def fit(w,a):
        rot = np.exp(1j*(w[:,None]*t+.5*a[:,None]*t*t))
        means = rot.mean(1)
        unit = rot-means[:,None]
        radius = (unit.conj()*(z-z.mean())).sum(1)/np.maximum(.01,(abs(unit)**2).sum(1))
        center = z.mean()-means*radius
        err = np.sqrt((abs(rot*radius[:,None]+center[:,None]-z)**2).mean(1))
        cost = err+.045*abs(a)+.012*abs(center)
        cost[(abs(radius)<.25)|(abs(radius)>2.5)] = np.inf
        k = int(cost.argmin())
        return w[k],a[k],center[k],radius[k],err[k],cost[k]
    rates = np.arange(.3,2.71,.06)
    w = np.r_[rates,-rates]
    base = fit(w,np.zeros_like(w))
    fine,acc = np.meshgrid(np.arange(-.65,.66,.025)+base[0],np.arange(-.36,.361,.04))
    best = fit(fine.ravel(),acc.ravel())
    w,a,center,radius,err,cost = best if best[-1]+.002<base[-1] else base
    if not np.isfinite(cost) or err>.20 or abs(w)<.25:
        return None
    # Limit extrapolated acceleration after three seconds to avoid runaway.
    h = np.arange(1,HORIZON+1)*DT
    active = np.minimum(h,3.)
    yz = center+radius*np.exp(1j*(w*h+a*active*(h-.5*active)))
    points = np.column_stack([np.full_like(h,np.median(xyz[-15:,0])),yz.real,yz.imag])
    trust = np.clip((.21-err)/.15,0.,1.)*min(1.,-t[0]/2.5)
    return points,float(trust),float(w),float(a),float(err)


def forecast_center(plan,deadline):
    """Look up a target center at an absolute meeting tick, before rim offsets."""
    step,rem = divmod(deadline-plan['start'],INTERVAL)
    if rem or not 1<=step<=len(plan['forecast']):
        raise ValueError('Meeting time outside forecast grid')
    return plan['forecast'][step-1]


class Strategy:
    max_ticks = 215

    def __init__(self,eta,commitment=False,retarget=None,motion=None):
        self.motion = motion
        self.prediction = None
        if commitment and retarget is not None:
            raise ValueError('Choose one delay policy')
        self.retarget = retarget
        self.eta = eta
        self.commitment = commitment
        self.obs = deque(maxlen=120)
        self.body = deque(maxlen=6)
        self.plan = None
        self.release = 0
        self.cooldown = 0

    def holding(self,now):
        return (self.retarget is not None and self.plan is not None and
                self.plan['action']!='cut' and now<self.release+4)

    def step(self,p,odom):
        self.body.append(odom.x.copy())
        now = odom.tick
        if 'observation' in p:
            if self.obs and now-self.obs[-1][0]>24:
                self.obs.clear()
                self.plan = None
            self.obs.append((now,np.array(p['observation'])))
        while self.obs and self.obs[0][0]<now-120:
            self.obs.popleft()
        if self.motion is not None:
            from speed_change import predict
            self.prediction = predict(self.motion,self.obs,now)
            if self.prediction is not None:
                _,trust,w,a,error = self.prediction
                p['speed_change'] = dict(omega=w,alpha=a,trust=trust,error=error)
        if not self.obs or now-self.obs[-1][0]>8:
            # A short occlusion freezes the last aim through a scheduled
            # launch. It neither refreshes the track nor extends the deadline.
            if self.holding(now):
                return
            if self.plan and now<=self.release:
                p.update(cancelled=True,cancel_reason='lost_track')
            self.plan = None
            self.release = 0

    @staticmethod
    def travel_time(passage,eta,distance):
        estimate = getattr(getattr(passage,'pilot',None),'speed_estimate',None)
        if estimate is None:
            return eta,1.
        return estimate.travel(eta,distance),estimate.limit/estimate.nominal

    @torch.no_grad()
    def search(self,p,odom,passage,c):
        now = odom.tick
        remaining = min(HORIZON,self.max_ticks-now)
        fit = self.prediction if self.motion is not None else orbit(self.obs,now)
        if fit is None or remaining<10 or len(self.body)<6:
            return None
        points,trust,w,a,err = fit
        ticks = np.arange(10,remaining+1,INTERVAL)
        centers = points[ticks-1]
        delta = centers-odom.x
        if c.ring:
            side = -delta[:,1:]
            delta[:,1:] += side*(.78*c.radius/np.maximum(.1,np.linalg.norm(side,axis=1)))[:,None]
        v = (self.body[-1]-self.body[0])/.25
        x = features(delta,v,odom.R[:,1],passage.thrust)
        eta = self.eta(torch.from_numpy(x)).numpy()
        eta,ratio = self.travel_time(passage,eta,x[:,0])
        ahead = delta@odom.R[:,0]
        eta += .32*np.maximum(0.,1-ahead/np.maximum(.1,x[:,0]))
        # Compare departure now with timed coasting and braking. Coast keeps
        # forward progress while a stop incurs a launch penalty.
        delays = np.array([0,4,8,16,4,8,16])
        speed = max(0.,float(v@odom.R[:,0]))
        coasting = np.array([False,True,True,True,False,False,False])
        lost = delays*DT*np.where(coasting,max(.20,1-.66*speed/ratio),.95)
        arrival = eta[None]+lost[:,None]
        slack = ticks[None]*DT-arrival
        risk = .04*ticks*DT*(1.1-trust)
        cost = abs(slack)+np.maximum(-slack,0.)*.4+risk+.024*ticks*DT
        cost += .08*x[:,1]
        cost -= delays[:,None]*DT*np.where(coasting[:,None],.16,.07)
        cost[1:,:] += .045
        cost[delays[:,None]+8>=ticks[None]] = np.inf
        if now<self.cooldown or trust<.55:
            cost[1:] = np.inf
        mode,k = np.unravel_index(cost.argmin(),cost.shape)
        if abs(slack[mode,k])>.95 or trust<.25:
            return None
        action = 'cut' if not mode else 'glide' if coasting[mode] else 'wait'
        return dict(start=int(now),deadline=int(now+ticks[k]),launch=int(now+delays[mode]),
                    action=action,point=(odom.x+delta[k]).tolist(),trust=trust,
                    eta=float(eta[k]),omega=w,alpha=a,error=err,
                    slack=float(slack[mode,k]),immediate=float(cost[0].min()),
                    cost=float(cost[mode,k]),forecast=points[4::5].tolist())

    @torch.no_grad()
    def correct(self,c,odom,passage):
        now = odom.tick
        plan = self.plan
        left = plan['deadline']-now
        if left<=0:
            self.plan = None
            return
        # Keep the search record immutable for scoring. Refit using every
        # stereo fix, including the newest one, at the original meeting time.
        center = np.asarray(plan['center'])
        fit = None
        if self.obs and self.obs[-1][0]==now:
            fit = self.prediction if self.motion is not None else orbit(self.obs,now,dense=True)
        fresh = fit is not None and fit[1]>=.25
        if fresh:
            center = center+.45*fit[1]*(fit[0][left-1]-center)
        delta = center-odom.x
        if c.ring:
            delta[1:] *= 1.-.78*c.radius/max(.1,np.linalg.norm(delta[1:]))
        point = odom.x+delta
        check = dict(start=plan['start'],launch=plan['launch'],deadline=plan['deadline'],
                     fresh=fresh,center=center.tolist(),point=point.tolist(),
                     shift_m=float(np.linalg.norm(point-plan['point'])))
        c.meta['retarget'] = check
        plan.update(center=check['center'],point=check['point'])
        if now>=self.release:
            return

        # Reassess only the remaining cost of the delay. Updated odometry
        # already includes all speed lost or retained on preceding ticks.
        model,allowance = self.retarget
        v = (self.body[-1]-self.body[0])/.25
        x = features(delta[None],v,odom.R[:,1],passage.thrust)
        eta = float(model(torch.from_numpy(x))[0])
        eta,ratio = self.travel_time(passage,eta,float(x[0,0]))
        eta = float(eta)
        eta += .32*max(0.,1-float(delta@odom.R[:,0])/max(.1,float(x[0,0])))
        speed = max(0.,float(v@odom.R[:,0]))
        loss = max(.20,1-.66*speed/ratio) if plan['action']=='glide' else .95
        waiting = (self.release-now)*DT*loss
        slack = left*DT+allowance-eta-waiting
        plan['eta'] = eta
        check.update(eta_s=eta,delay_s=waiting,slack_s=slack,allowance_s=allowance)
        if slack<0.:
            c.meta.update(cancelled=True,cancel_reason='unreachable')
            if eta<=left*DT+allowance:
                # Leaving now can still save the same crossing.
                self.release = plan['launch'] = now
                check['early_launch'] = True
            else:
                # Even an immediate launch is late. Return to the short
                # planner until the next search for a different crossing.
                self.release = 0
                self.plan = None
                check['early_launch'] = False

    def guide(self,c,odom,passage):
        now = odom.tick
        p = c.meta
        if self.retarget is not None and self.plan and (self.holding(now) or now%INTERVAL):
            self.correct(c,odom,passage)
        elif now%INTERVAL==0 and not (self.release and 0<=now-self.release<4):
            new = self.search(p,odom,passage,c)
            if self.plan and now<self.release:
                # During cooldown the challenger departs immediately. Its
                # chosen arrival time can differ even on a perfect orbit.
                reason = 'no_plan'
                if new is not None:
                    if self.commitment:
                        deadline = self.plan['deadline']
                        a,b = forecast_center(self.plan,deadline),forecast_center(new,deadline)
                        reason = 'forecast_shift'
                    else:
                        a,b = self.plan['point'],new['point']
                        reason = 'point_shift'
                    p['crossing_drift_m'] = float(np.linalg.norm(np.subtract(a,b)))
                if new is None or p['crossing_drift_m']>.8:
                    self.release = 0
                    self.plan = None
                    p.update(cancelled=True,cancel_reason=reason)
            else:
                self.plan = new
                if new and self.retarget is not None:
                    self.plan = dict(new,center=forecast_center(new,new['deadline']))
                if new and new['action']!='cut':
                    self.release = new['launch']
                    self.cooldown = self.release+30
            if new:
                p['search'] = new
        if self.plan is None:
            return
        if c.goal is None:
            if not self.holding(now):
                return
            c.goal = np.array(self.plan['point'])
            p['held_aim'] = True
        plan = self.plan
        left = plan['deadline']-now
        if left<=0 or now-plan['start']>20:
            self.plan = None
            return
        phase = plan['action'] if now<self.release else 'cut'
        point = np.asarray(plan['point'])
        trust = plan['trust']
        # Keep the terminal surface match, and taper toward the near-term
        # contact planner when within the final metre.
        blend = .82*trust*min(1.,max(0.,(np.linalg.norm(point-odom.x)-.55)/1.25))
        c.goal += blend*(point-c.goal)
        if self.release and 0<=now-self.release<4:
            phase = 'launch'
        p.update(goal=c.goal.tolist(),strategy=phase,launch=plan['launch'],
                 deadline=plan['deadline'],strategic_weight=blend)
        passage.crossing = (phase,(point-odom.x)@odom.R,left*DT,trust,plan['eta'])
        estimate = getattr(getattr(passage,'pilot',None),'speed_estimate',None)
        if estimate is not None:
            passage.crossing += (estimate.limit/estimate.nominal,)


def preference(paths,speeds,plan):
    # Score actual short trajectories, before ordinary clearance and hazard
    # penalties. Never reuse the drive index from the 2.5 s proposal set.
    phase,point,seconds,trust,eta = plan[:5]
    ratio = plan[5] if len(plan)>5 else 1.
    target = paths.new_tensor(point)
    n = min(paths.shape[1],max(1,round(seconds/DT)))
    miss = (paths[:,n-1]-target).norm(dim=1)
    if seconds<=paths.shape[1]*DT:
        cost = miss
    else:
        remaining = seconds-paths.shape[1]*DT
        speed = speeds[:,n-1].clamp(0.,1.4*ratio)
        cost = (miss-(ratio*remaining+.25*(speed-ratio))).abs()
    bonus = 2.*(cost.min()-cost).clamp(-1.,0.)
    if len(plan)>6:
        # Overrides are preferences only. Passage.adjust still applies the
        # swept-volume, stop, learned obstacle and spatial memory penalties.
        drive,weight = plan[6:]
        bonus.view(5,-1)[drive] += weight
    elif phase=='launch':
        bonus.view(5,-1)[0] += 3.
    elif phase!='cut':
        mode = 4 if phase=='glide' else 2
        bonus.view(5,-1)[mode] += 8.
    return trust*bonus


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('roots',nargs='+',type=Path)
    p.add_argument('--resume',type=Path,help='Refine travel time on strategic and committed swims')
    train(**vars(p.parse_args()))
