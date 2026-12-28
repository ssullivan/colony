"""Active stereo sampling with delayed information feedback."""
import numpy as np
import torch
from odometry import centers

# Five gaze sectors in body yaw/pitch degrees. Preserve 33 fixed points
# including the perimeter. Move only 16 interior samples.
SECTORS = np.array([[0.,0.],[-18.,0.],[18.,0.],[0.,16.],[0.,-16.]])
retained = ~torch.isin(centers,torch.tensor([64.,96.,160.,192.])).all(1)
fixed = centers[retained]
offsets = torch.cartesian_prod(*[torch.arange(-3.,4.,2)*6]*2)
uv = torch.cartesian_prod(*[torch.arange(-4.,5.,2)]*2)
ang = np.deg2rad(SECTORS)
direction = np.column_stack([np.ones(len(ang)),np.tan(ang)])
# Same set of world cells before and after an action, at 15 cm resolution.
probe = np.array([[d,y,z] for d in np.arange(1.15,2.5,.15)
                  for y in np.arange(-2,3)*.15 for z in np.arange(-2,3)*.15])
fan = direction[:,None]*probe[None,:,:1]+np.column_stack([np.zeros(len(probe)),probe[:,1:]])


def sites(image,rig,pose,action,inspect_ray=None):
    ray = (direction[action] if inspect_ray is None else inspect_ray)@rig.camera(pose,-1).numpy()
    center = 127.5+ray[1:]*[rig.focal,-rig.focal]/max(.1,ray[0])
    base = torch.as_tensor(np.clip(center,44,211)).round().long()+offsets.long()
    candidates = base[:,None]+uv.long()
    x,y = candidates.unbind(2)
    # Prefer horizontal contrast for disparity, with some vertical structure.
    dx = (image[y,x+1]-image[y,x-1]).abs()
    dy = (image[y+1,x]-image[y-1,x]).abs()
    quality = dx+.4*torch.minimum(dx,dy)-.15*uv.square().sum(1)
    duplicate = (candidates%32==0).all(2)
    pick = quality.masked_fill(duplicate,-torch.inf).argmax(1)
    return torch.cat((fixed,candidates[torch.arange(16),pick].float()))


def evidence(grid,keys,t):
    ids = grid.index(keys.reshape(-1,3))
    known = (grid.tag[ids]==keys.reshape(-1,3)).all(1)
    confidence = np.abs(grid.value[ids])*np.exp2((grid.time[ids]-t)/100.)
    return (known*(1-np.exp(-confidence))).reshape(keys.shape[:-1]).mean(-1)


class Scout:
    """Shared ridge regression of information gain, with a per-action bias."""
    def __init__(self,state=None):
        self.rng = np.random.default_rng(721)
        self.A = np.eye(11)*2
        self.b = np.zeros(11)
        self.count = 0
        if state:
            self.A,self.b = state["A"].numpy().copy(),state["b"].numpy().copy()
            self.count = state["count"]
            self.rng.bit_generator.state = state["rng"]

    def state(self):
        return dict(A=torch.tensor(self.A),b=torch.tensor(self.b),count=self.count,
                    rng=self.rng.bit_generator.state)

    def choose(self,x,explore):
        if explore and self.rng.random()<.35:
            return int(self.rng.integers(5))
        return int(np.argmax(x@np.linalg.solve(self.A,self.b)+.025*x[:,0]+.008*x[:,1]))

    def learn(self,x,gain):
        self.A += np.outer(x,x)
        self.b += gain*x
        self.count += 1


class Look:
    def __init__(self):
        self.action = 0
        self.pending = None
        self.stats = None
        self.shift = np.zeros(2)

    def update(self,brain,fish,env,s,explore,train):
        o,m = fish.odom,fish.spatial
        protected = fish.escape.phase or fish.attention.mode in ("search","override") or abs(float(s[6]))>.35
        if protected:
            self.pending = None
            self.shift[:] = 0.
        self.stats = None
        if o.tick%3==0:
            grid = m.grids[1]
            gain = None
            if self.pending is not None:
                keys,prior,features = self.pending
                gain = float(evidence(grid,keys,o.tick)-prior)
                if train:
                    brain.learn(features,gain)
            self.pending = None
            keys = np.floor((fan@o.R.T+o.x)/grid.size).astype(np.int32)
            confidence = evidence(grid,keys,o.tick)
            self.stats = dict(sector=self.action,gain=gain,coverage=float(confidence.mean()),
                              matches=len(o.scans[0]),updates=brain.count)
            self.action = 0
            if not protected:
                # Alignment with intended travel and target, plus measured texture.
                aim = np.asarray(env.aim)
                path = np.zeros(2)
                if m.route is not None:
                    v = (m.route[10]-o.x)@o.R
                    path = np.degrees(np.arctan2(v[1:],max(v[0],.2)))
                def aligned(p):
                    return np.exp(-((SECTORS-p)**2).sum(1)/500)
                texture = o.texture
                x = np.column_stack((1-confidence,aligned(path),aligned(aim),texture,
                                     (1-confidence)*texture,aligned(path)*(1-confidence),np.eye(5)))
                self.action = brain.choose(x,explore)
                self.pending = keys[self.action],confidence[self.action],x[self.action]
                self.shift = SECTORS[self.action]*(.12 if fish.focus.pursue else .32)
        inspect = getattr(m,"inspect",None)
        if inspect is not None:
            if self.stats is not None:
                self.stats["inspect_ray"] = None if o.inspect_ray is None else o.inspect_ray.tolist()
            fix = getattr(inspect,"fix",None)
            if fix is None:
                inspect.direct(o,protected,fish.focus.pursue,self.stats)
            else:
                if self.stats is not None:
                    self.stats["pin"] = None if o.pin is None else o.pin.tolist()
                fix.direct(inspect,o,fish.stepper,protected,fish.focus.pursue,self.stats)
                if fix.stats is not None:
                    self.pending = None
                    self.shift[:] = 0.
                    if self.stats is not None:
                        self.stats["fix"] = fix.stats
            o.inspect_ray = inspect.ray
            if inspect.aim is not None:
                # The learned sector did not drive this scan. Never attribute
                # an inspection to the sector bandit.
                self.pending = None
                self.shift = np.clip(inspect.aim-np.asarray(env.aim),-10.,10.)*(.25 if fish.focus.pursue else .7)
                if fix is not None and fix.point is not None:
                    self.shift = inspect.aim-np.asarray(env.aim)
        o.sector = self.action
        if not protected:
            env.aim = np.clip(np.asarray(env.aim)+self.shift,[-32,-22],[32,22]).tolist()
