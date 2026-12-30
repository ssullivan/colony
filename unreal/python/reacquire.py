"""Per-swim sphere identity, compensated bearing search and visual confirmation."""
from pathlib import Path
import numpy as np
import torch
import native_retina as native
from torch.nn import functional as F
from object_memory import DT


weights = torch.tensor(np.loadtxt(Path(__file__).with_name("near_sphere.csv")),dtype=torch.float32)
kernel,bias,read,offset = weights.split([12*169,12,12,1])
axis = torch.linspace(-1.,1.,9)
disk = torch.cartesian_prod(axis,axis)
disk = disk[disk.norm(dim=1)<=1.]


def signature(image,pixel,radius,retina=None):
    if retina:
        xy = torch.as_tensor(pixel,dtype=torch.float32)+radius*disk
        patch = native.read(image[0,0],native.retina(xy,retina))
        return F.normalize(patch-patch.mean(),dim=0)
    grid = (torch.as_tensor(pixel,dtype=torch.float32)+radius*disk-127.5)/128
    patch = F.grid_sample(image,grid[None,None],align_corners=False).flatten()
    return F.normalize(patch-patch.mean(),dim=0)


def candidates(image,retina=None):
    for size in ((128,96,64,40,24) if retina else (96,64,40,24)):
        x = F.interpolate(image,size=size,mode="bilinear",align_corners=False,antialias=True)
        h = F.conv2d((x-150)/40,kernel.view(12,1,13,13),bias).relu()
        scores = F.conv2d(h,read.view(1,12,1,1),offset)[0,0]
        y,x = divmod(int(scores.argmax()),scores.shape[1])
        value = float(scores[y,x])
        if value<2:
            continue
        xy = np.array([x,y],float)
        if 0<x<size-13 and 0<y<size-13:
            w = scores[y-1:y+2,x-1:x+2].flatten().softmax(0).view(3,3)
            xy += [float(w[:,2].sum()-w[:,0].sum()),float(w[2].sum()-w[0].sum())]
        pixel,radius = (xy+6.5)*256/size-.5,4.5*256/size
        if retina:
            pixel,radius = native.bearing(pixel,retina,radius)
        yield pixel,radius,value


def angles(v):
    return np.array([np.arctan2(v[1],v[0]),np.arctan2(v[2],np.hypot(*v[:2]))])


class Recognition:
    def __init__(self):
        self.anchor = self.template = self.pending = None
        self.last = -1000
        self.velocity = 0.
        self.confirmed = self.bearing = self.aim = None
        self.radius = 0.
        self.returns = 0
        self.near = False
        self.predictive = False
        self.lock = 0
        self.line = None
        self.angular = np.zeros(2)

    def update_line(self, o, ray):
        # Inertial line-of-sight rate excludes the fish's own rotations.
        world = o.R@ray
        dt = o.tick-self.last
        if self.line is not None and 0 < dt <= 3 and self.line@world > .98:
            change = angles(ray)-angles(o.R.T@self.line)
            self.angular = .72*self.angular+.28*np.clip(change/(dt*DT), -.9, .9)
            self.lock += 1
        else:
            self.lock = 1
            self.angular.fill(0.)
        self.line = world

    def glance(self, o):
        age = o.tick-self.last
        if not self.predictive or self.lock < 3 or not 1 <= age <= 12:
            return None
        # Sweep around the last compensated sightline as uncertainty grows.
        local = o.R.T@self.line
        if local[0] < .12:
            return None
        aim = np.degrees(angles(local)+self.angular*min(.35, DT*(age+1)))
        if age >= 5:
            aim[0] += 6 if age < 9 else -6
        return np.clip(aim, [-32,-22], [32,22]).tolist()

    def predict(self,o):
        if self.anchor is None or o.tick-self.last>120:
            return None
        age = (o.tick-self.last)*DT
        expected = self.anchor.copy()
        # Saturating displacement keeps a brief velocity estimate from
        # driving the search arbitrarily far during long visual gaps.
        expected[1] += self.velocity*1.6*(1.-np.exp(-age/1.6))
        return o.R.T@(expected-o.x)-[.12,0,.02]

    def confirm(self,tick,ray):
        last = self.pending
        self.pending = tick,ray
        return last is not None and 0<tick-last[0]<=3 and last[1]@ray>.99

    def step(self,o,eyes,pose,hint=None):
        self.guided = False
        self.confirmed = self.bearing = self.aim = None
        origin = o.x+o.R@np.array([.12,0.,.02])
        R = o.rig.camera(pose,0).numpy()
        retina = getattr(o,'retina',None)
        image = eyes.mean(0)[None,None]
        age = o.tick-self.last
        if not self.near and o.observed is not None and len(o.sightings)>=3 and (
                age<7 or self.anchor is None):
            _,point,_ = o.sightings[-1]
            self.anchor = np.r_[6.8,point]
            self.last = o.tick
            self.velocity = np.clip(o.speed or 0.,-1.6,1.6)
            self.template = signature(image,o.observed,8.,retina)
            self.confirmed = o.observed
            return
        expected = self.predict(o)
        if expected is not None and age>=6:
            bearing = np.degrees(angles(expected))
            # Short glances when descending. Keep forward vision between
            # searches, even if the predicted target never materializes.
            if -74<bearing[1]<-20 and age%16<9:
                self.aim = np.clip(.48*bearing,[-14,-16],[14,0]).tolist()
        # The close-view head is unreliable on distant coral. Require
        # translation from the start of the far-sphere task before searching.
        if not self.near and (age<5 or np.linalg.norm(o.x)<1.4):
            return
        if expected is not None and expected[0]<.25*np.linalg.norm(expected) and age<55:
            return
        best = None
        for pixel,radius,value in candidates(image,retina):
            ray = R@np.r_[1.,(pixel-127.5)*[1,-1]/o.rig.focal]
            ray /= np.linalg.norm(ray)
            sim = 0.
            feature = signature(image,pixel,radius,retina)
            if self.template is not None and expected is not None:
                sim = float(self.template@feature)
            error = 0.
            if expected is not None:
                error = np.arccos(np.clip(ray@expected/max(np.linalg.norm(expected),1e-6),-1,1))
                if error>min(1.2,.25+.022*age) or (sim<-.15 and value<6):
                    continue
            score = min(value,12)+3*sim-6*error
            # Only rerank live detections that already passed appearance and motion gates.
            if hint is not None:
                score += 4.*max(0.,1.-np.linalg.norm(pixel-hint)/max(radius,16.))
            if best is None or score>best[0]:
                best = score,pixel,radius,ray,feature
        if best is None:
            return
        _,pixel,radius,ray,feature = best
        if not self.confirm(o.tick,o.R@ray):
            return
        if self.anchor is not None and 6<=age<=120:
            self.returns += 1
        self.template = feature if self.template is None or not self.near else F.normalize(.8*self.template+.2*feature,dim=0)
        if self.predictive:
            self.update_line(o, ray)
        self.last = o.tick
        self.guided = hint is not None and np.linalg.norm(pixel-hint)<max(radius,16.)
        self.confirmed = pixel
        self.bearing = angles(ray)
        self.radius = radius
        self.near = True
        self.velocity = 0.
        if self.predictive and self.lock >= 3:
            self.velocity = np.clip(self.angular[0]*.425*o.rig.focal/radius, -1.6, 1.6)
        self.anchor = origin+o.R@ray*(.425*o.rig.focal/radius)
        self.aim = None
