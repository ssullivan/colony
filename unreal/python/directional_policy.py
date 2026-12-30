"""A learned route choice at reset followed by inertial waypoint tracking."""
import argparse
from dataclasses import asdict
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from projection import Vision
from directional_reefs import NAMES

VISION = Vision('warped','matched',1024,.25,3.)
# Initial body frame, right and up components. Never indexed by the environment seed.
AXES = np.array([[0.,1.],[0.,-1.],[-1.,0.],[1.,0.],
                 [-.82,.82],[.82,.82],[-.82,-.82],[.82,-.82]])


def views(eyes,classes=4):
    if eyes.dtype != torch.uint8 or eyes.shape[1:] != (2,256,256):
        raise ValueError('Expected a batch of stereo G8 observations')
    x = F.avg_pool2d(eyes.float().mean(1,keepdim=True),4)
    x = (x-x.mean((2,3),keepdim=True))/x.std((2,3),keepdim=True).clamp_min(1.)
    # Rotate the four candidate sectors to the top. Shared weights prevent
    # separate direction-specific biases and make use of the square optics.
    sectors = [x.rot90(k,(-2,-1))[:,:,:29,9:55] for k in (0,2,3,1)]
    if classes == 8:
        # Center each corner on the same receptive field as an axial opening.
        # The square warp keeps both coordinates large near the corners.
        corners = torch.stack([x.rot90(k,(-2,-1)) for k in (0,1,3,2)],1)
        yy,xx = torch.meshgrid(torch.arange(29.)-10,torch.arange(46)-22.5,indexing='ij')
        grid = torch.stack((12.+(xx+yy)*.7071,12.+(yy-xx)*.7071),-1)/32-1
        diag = F.grid_sample(corners.flatten(0,1),grid.expand(len(x)*4,-1,-1,-1),
                             padding_mode='border',align_corners=False)
        sectors.extend(diag.unflatten(0,(len(x),4)).unbind(1))
    return torch.stack(sectors,1)


class RouteNet(nn.Module):
    def __init__(self,classes=4):
        super().__init__()
        self.classes = classes
        self.net = nn.Sequential(nn.Conv2d(1,8,5,2,2),nn.SiLU(),
                                 nn.Conv2d(8,16,3,2,1),nn.SiLU(),
                                 nn.Conv2d(16,16,3,2,1),nn.SiLU(),
                                 nn.Flatten(),nn.Linear(16*4*6,1))

    def forward(self,x):
        return self.net(x.flatten(0,1)).reshape(-1,self.classes)


def load(path,vision):
    ck = torch.load(path,map_location='cpu',weights_only=True)
    classes = len(ck['classes'])
    if ck['vision']!=asdict(vision) or classes not in (4,8) or tuple(ck['classes'])!=NAMES[:classes]:
        raise ValueError('Directional policy requires matching camera calibration and route classes')
    net = RouteNet(classes)
    net.load_state_dict(ck['model'])
    net.multi = ck.get('multi',False)
    net.depth_bias = ck.get('depth_bias',0.)
    return net.eval().requires_grad_(False)


@torch.no_grad()
def choose(net,eyes):
    raw = net(views(torch.tensor(eyes)[None],net.classes))[0]
    scores = raw.sigmoid() if getattr(net,'multi',False) else raw.softmax(0)
    return int(scores.argmax()),scores.tolist()


def front_depth(rectified):
    """Median depth of the near reef face in a level reset observation."""
    from odometry import triangulate
    from binocular import Rig
    points = torch.arange(28.,230.,16.)
    sites = torch.cartesian_prod(points,points)
    _,depth,_,_ = triangulate(torch.tensor(rectified,dtype=torch.float32),Rig(),(0.,0.),sites)
    good = depth[(depth>1.) & (depth<5.8)]
    return float(np.median(good)) if len(good)>=8 else float('nan')


class ExitAim:
    """Per-swim estimate of the goal's transverse position after the opening."""
    def __init__(self):
        self.offset = np.zeros(2)
        self.seen = False
        self.range = 3.6
        self.multi = False
        self.last = None
        self.velocity = np.zeros(2)

    def calibrate(self,rectified,bias):
        self.multi = True
        depth = front_depth(rectified)
        if np.isfinite(depth):
            self.range = float(np.clip(depth+bias,2.5,5.))

    def update(self,odom):
        # Intersect fresh bearings with the same nominal range plane as odometry.
        # Do not treat a search prediction as an observation.
        identity = odom.recognition
        pixel = identity.confirmed if identity is not None else None
        if pixel is None:
            pixel = odom.observed
        if pixel is None or odom.x[0] >= 6.55:
            return
        rig = odom.rig
        ray = np.r_[1.,(np.asarray(pixel)-127.5)*[1.,-1.]/rig.focal]
        world = odom.R@rig.camera(odom.pose,0).numpy()@ray
        if world[0]<.4:
            return
        origin = odom.x+odom.R@np.array([.12,0.,.02])
        yz = origin[1:]+world[1:]*(6.8-origin[0])/world[0]
        if abs(yz[0])>2. or abs(yz[1])>1.25:
            return
        # Smooth brief false matches and retain the last estimate across loss.
        self.offset += (.25 if self.seen else .5)*(yz-self.offset)
        if self.multi:
            if self.last is not None:
                dt = (odom.tick-self.last[0])*.05
                if 0<dt<.5:
                    speed = (yz-self.last[1])/dt
                    self.velocity = .8*self.velocity+.2*np.clip(speed,-1.,1.)
                else:
                    self.velocity.fill(0.)
            self.last = (odom.tick,yz)
        self.seen = True


def reference(choice,odom,horizon,aim,interceptor=None):
    # Nominal gate and target range priors in metres, common to all reefs.
    # No true position, opening coordinates or simulator distance are read.
    x = odom.x
    axis = AXES[choice]
    # Start straightening as the nose enters the opening. Account for the
    # lag between angular rate commands and a change in swimming direction.
    after = x[0] >= aim.range-.25
    if after:
        aim.update(odom)
    target = aim.offset
    if aim.multi and aim.last is not None:
        age = (odom.tick-aim.last[0])*.05
        target = target+max(0.,.3-age)*aim.velocity
    goal = np.r_[6.8,target] if after else np.r_[aim.range,axis*1.35]
    pursuing = after and interceptor is not None and interceptor.goal is not None
    if pursuing:
        goal = interceptor.goal
    delta = goal-x
    delta[0] = max(delta[0],.4 if pursuing else .95)
    desired = odom.R.T@delta
    pitch = np.arctan2(desired[2],np.hypot(*desired[:2]))
    yaw = np.arctan2(desired[1],desired[0])
    gyro = odom.gyro
    error = np.array([pitch,yaw])-.17*np.array([-gyro[1],gyro[2]])
    rate = np.clip(3.8*error,[-1.5,-1.8],[1.5,1.8])
    decay = torch.exp(-torch.arange(horizon,dtype=torch.float32)*.16)
    return decay[:,None]*torch.tensor(rate,dtype=torch.float32)


def train(folders,out,seed=451,steps=300,eight_routes=False,resume=None):
    from directional_reefs import verify
    torch.manual_seed(seed)
    torch.set_num_threads(3)
    classes = 8 if eight_routes else 4
    examples = {}
    for folder in folders:
        paths = sorted(folder.glob('*.npy'))
        verify(folder,[int(p.stem) for p in paths],classes)
        for path in paths:
            key = int(path.stem)
            if key in examples:
                raise ValueError('Duplicate reef')
            examples[key] = path
    keys = sorted(examples)
    if len(keys)<32 or len(keys)%classes:
        raise ValueError('Provide at least 32 reefs in complete direction groups')
    x = views(torch.from_numpy(np.stack([np.load(examples[k]) for k in keys])),classes)
    # Labels have been checked against the physics sweeps in verify().
    y = torch.tensor([k%classes for k in keys])
    split = len(keys)-16
    net = RouteNet(classes)
    if resume:
        parent = torch.load(resume,weights_only=True,map_location='cpu')
        if set(keys).intersection(parent['train']+parent['validation']):
            raise ValueError('Continuation expects fresh reefs')
        net.load_state_dict(load(resume,VISION).state_dict())
    opt = torch.optim.AdamW(net.parameters(),lr=.003)
    out.mkdir(parents=True,exist_ok=False)
    best = float('inf')
    for step in range(1,steps+1):
        ids = torch.randint(split,(24,))
        batch = x[ids]
        if torch.rand(())<.5:
            batch = batch.flip(-1)
        logits = net(batch+.08*torch.randn_like(batch))
        loss = F.cross_entropy(logits,y[ids])
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%25==0:
            with torch.no_grad():
                val = net(x[split:])
                n = int((val.argmax(1)==y[split:]).sum())
                ce = float(F.cross_entropy(val,y[split:]))
                print(step,'validation',n,'of 16',ce,flush=True)
                if ce<best:
                    best = ce
                    meta = dict(vision=asdict(VISION),classes=NAMES[:classes],train=keys[:split],
                                parent=str(resume) if resume else None,
                                validation=keys[split:],correct=n,seed=seed,step=step)
                    torch.save(dict(model=net.state_dict(),**meta),out/'best.pt')
                    (out/'training.json').write_text(json.dumps(meta,indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('folders',nargs='+',type=Path)
    parser.add_argument('--eight-routes',action='store_true')
    parser.add_argument('--resume',type=Path)
    train(**vars(parser.parse_args()))
