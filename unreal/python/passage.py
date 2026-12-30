"""Short-range binocular mapping and motor rollouts for the recurrent planner."""
from collections import deque
import numpy as np
import torch
from torch.nn import functional as F
from gaze import TAN
from binocular import Rig,sparse
from interception import rotate
from body import DT
from refinement import fin_step
from obstacle import openings

FOCAL = 128 / TAN
BASELINE = .06
HULL = .152  # bounding sphere of the 14 x 3.6 x 4.5 cm half-extents
# Compare 9x9 patches on a 13x13 lattice. Include distant matches as
# competitors, so an object at infinity isn't forced into the near map.
grid = torch.arange(26,231,17)
pixels = torch.stack(torch.meshgrid(grid,grid,indexing="ij")[::-1],-1).reshape(-1,2)
patch = torch.arange(-4,5)
uv = pixels[:,None]+torch.cartesian_prod(patch,patch)
rays = torch.cat((torch.ones(*uv.shape[:2],1),(uv-127.5)*torch.tensor([1.,-1.])/FOCAL),2)
disparities = torch.arange(21.)[:,None,None,None]


def stereo(eyes,pose):
    # The baseline stays on the body even when the cameras rotate together.
    yaw,pitch = np.radians(pose)
    R = torch.tensor(rotate([0.,0.,yaw])@rotate([0.,-pitch,0.]),dtype=torch.float32)
    other = rays[None]-disparities/FOCAL*R[1]
    sample = other[...,1:]/other[...,:1]*torch.tensor([1.,-1.])/TAN
    images = torch.tensor(eyes,dtype=torch.float32)
    right = F.grid_sample(images[1:2,None],sample.reshape(1,-1,81,2),
                          align_corners=False).reshape(len(disparities),-1,81)
    left = images[0,uv[...,1],uv[...,0]]
    cost = (right-left).abs().mean(2)
    error,d = cost.min(0)
    alternate = cost.masked_fill((disparities[:,0,0]-d).abs()<=1,torch.inf).amin(0)
    valid = (d>=3)&(d<20)&(left.std(1)>4)&(error<.8*alternate)&(error<16)
    depth = BASELINE*FOCAL/d[valid]
    points = (rays[valid,40]@R.T)*depth[:,None]+torch.tensor([.12,-.03,.02])
    return points.numpy()


def stopping(speed,delay):
    # Allow one observation interval, nominal thrust lag and extra delay.
    # 2 m/s^2 is a planning assumption below nominal full reverse thrust.
    return speed.abs()*(.15+delay*DT)+speed.square()/4


def angular_response(commands,pilot):
    # Fin lag and angular damping are linear. Precompute the response of
    # each axis to the two initial states and to each command impulse.
    net = pilot.net
    n = commands.shape[1]
    if getattr(pilot,"response_steps",None)!=n:
        w,m = torch.zeros(n+2,2),torch.zeros(n+2,2)
        w[0],m[1] = 1.,1.
        response = []
        for i in range(n):
            u = torch.zeros_like(w)
            u[i+2] = 1/net.gain[1:]
            w = w*net.a[1:]+m*net.b[1:]+u*net.c[1:]
            m = .57375*m+.42625*u
            response.append(w)
        pilot.response = torch.stack(response).permute(2,1,0)
        pilot.response_steps = n
    initial = torch.stack((pilot.rw[0,1:],pilot.rm[0,1:]))
    inputs = torch.cat([initial.expand(len(commands),-1,-1),commands[:,:,:2]],1)
    return torch.bmm(inputs.permute(2,0,1),pilot.response).permute(1,2,0)


def rollout(commands,pilot,thrust_now,sway=None,prepared=None):
    v = commands.new_full((len(commands),),float(pilot.velocity[0]))
    m = torch.full_like(v,thrust_now)
    w = pilot.rw[:,1:].expand(len(v),2)
    fin = pilot.rm[:,1:].expand(len(v),2)
    net = pilot.net
    fast = prepared is not None or torch.is_inference_mode_enabled()
    water = getattr(pilot,'speed_estimate',None)
    speeds,angles = [],[]
    for u in (() if prepared is not None else commands.unbind(1)):
        thrust = net.swim(torch.stack((v,u[:,2],m),1)).flatten().clamp(-1,1)
        m = .57375*m+.42625*thrust
        if water is None:
            v = v+DT*(2.1*m-v*(.55+.7*v.abs()))/.9
        else:
            flow = v-water.current
            v = v+DT*(2.1*m-water.scale*flow*(.55+.7*flow.abs()))/.9
        speeds.append(v)
        if fast:
            continue
        aim = u[:,:2]/net.gain[1:]
        w = w*net.a[1:]+fin*net.b[1:]+aim*net.c[1:]
        fin = .57375*fin+.42625*aim
        angles.append(w)
    rates = angular_response(commands,pilot) if fast else torch.stack(angles,1)
    pitch,yaw = (DT*rates.cumsum(1)).unbind(2)
    axis = torch.stack((pitch.cos()*yaw.cos(),pitch.cos()*yaw.sin(),pitch.sin()),2)
    speed = torch.stack(speeds,1) if prepared is None else prepared
    motion = axis*speed[:,:,None]
    if sway is not None:
        m,v,demand,left = sway
        lateral = []
        for i in range(speed.shape[1]):
            m,v = fin_step(m,v,demand if i<left else 0.)
            lateral.append(v)
        right = torch.stack((-yaw.sin(),yaw.cos(),torch.zeros_like(yaw)),2)
        motion += right*speed.new_tensor(lateral)[None,:,None]
    return (motion*DT).cumsum(1),speed


class Passage:
    def __init__(self,pilot,discount=False):
        self.pilot = pilot
        self.sway = None
        self.thrust = 0.
        self.landmark = None
        self.caution = 1.
        self.spatial = None
        self.obstacle = self.sample = None
        self.cloud = deque(maxlen=4)
        self.points = torch.empty(0,3)
        self.goal = None
        self.stats = {}
        self.discount = discount

    def update(self,eyes,pose,memory,thrust,optics=None,odometry=None):
        self.thrust = float(thrust)
        R,x = memory.attitude,memory.position
        if odometry is not None:
            if odometry.tick%3==0:
                self.cloud.append(odometry.points@R.T+x)
        elif memory.tick%3==1:
            p = stereo(eyes,pose) if optics is None else sparse(eyes,pose,Rig(*optics))
            self.cloud.append(p@R.T+x)
        if self.cloud:
            self.points = torch.tensor((np.concatenate(self.cloud)-x)@R,dtype=torch.float32)
        self.goal = None
        if memory.point is not None:
            self.goal = torch.tensor(R.T@(np.r_[6.8,memory.forecast(.65)]-x),dtype=torch.float32)
            self.weight = max(0.,1.-memory.age/36)

    def adjust(self,commands,score,prepared=None):
        paths,v = rollout(commands,self.pilot,self.thrust,self.sway,prepared)
        reserve = stopping(v,self.pilot.adapter.delay)
        estimate = getattr(self.pilot,'envelope',None)
        if estimate is not None and estimate.planning:
            # Keep the standard clearance floor even if the fitted thrust is high.
            delay = max(self.pilot.adapter.delay,estimate.delay)
            reserve = torch.maximum(reserve,v.abs()*(.15+delay*DT)+v.square()/(4*estimate.strength))
            reserve[:,0].clamp_min_(estimate.measures['stop_m'] or 0.)
        penalty = torch.zeros_like(score)
        clearance = None
        if len(self.points):
            # Use the closest mapped surface to the swept hull along each
            # path, and check the remaining stopping margin ahead of it.
            distances = torch.cdist(paths.flatten(0,1),self.points).view(*v.shape,-1)
            clearance = distances.amin(2)-HULL
            # Optional sensitivity test: halve confidence in the projection
            # about every quarter second as heading and velocity errors accrue.
            weight = .87**torch.arange(v.shape[1]) if self.discount else 1.
            penalty = 18*(weight*((.18-clearance)/.18).clamp(0,1)).amax(1)
            forward = torch.diff(paths,dim=1,prepend=torch.zeros_like(paths[:,:1]))
            tip = paths+F.normalize(forward,dim=2)*reserve[:,:,None]
            gap = torch.cdist(tip.flatten(0,1),self.points).amin(1).view_as(v)-HULL
            penalty += 5*(weight*((.15-gap)/.15).clamp(0,1)).amax(1)
        bonus = torch.zeros_like(score)
        if self.goal is not None:
            miss = (paths[:,12]-self.goal).norm(dim=1)
            bonus = (miss[0]-miss).clamp(-.05,.05)*6*self.weight
            bonus = torch.where(penalty>0,0.,bonus)
        if getattr(self,'crossing',None) is not None:
            from strategic import preference
            extra = preference(paths,v,self.crossing)
            score = score+torch.where(penalty>0,extra.clamp_max(0.),extra)
        result = score-self.caution*penalty+bonus/self.caution
        self.sample = None
        risk = None
        if self.obstacle is not None and clearance is not None:
            x = openings(paths,self.points,distances)
            risk = self.obstacle.risk(x)
            # Only redistribute preference. Preserve geometric penalties.
            original = int(result.argmax())
            result = result-9.*risk
        if self.spatial is not None:
            result = self.spatial.score(paths,result)
        before_reef = int(result.argmax())
        if self.landmark is not None and clearance is not None:
            # A repeated classification can add a small cost only where
            # independent stereo geometry already predicts close passage.
            near = (paths-self.landmark).norm(dim=2) < .62
            cost = (near*((.24-clearance)/.24).clamp(0, 1)).amax(1)
            result = result-.6*cost
        i = int(result.argmax())
        self.stats = dict(points=len(self.points),stop=float(reserve[i,0]),
                          clearance=float(clearance[i].min()) if clearance is not None else None,
                          changed=i!=int(score.argmax()),guided=self.goal is not None,
                          penalty=float(penalty[i]),bonus=float(bonus[i]))
        if self.landmark is not None:
            self.stats.update(reef_redirect=i!=before_reef)
        if self.spatial is not None:
            self.stats.update(places=len(self.spatial.nodes),links=len(self.spatial.links),
                              recalled=len(self.spatial.points),map_changed=self.spatial.changed)
        if risk is not None:
            self.sample = x[i].detach().clone()
            self.stats.update(blocked=float(risk[i]),rerouted=i!=original,
                              original_risk=float(risk[original]))
        return result
