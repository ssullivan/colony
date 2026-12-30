"""Short-baseline visual-inertial tracking from synchronized cameras and IMU."""
from collections import deque
from time import perf_counter
from pathlib import Path
import numpy as np
import torch
import native_retina as native
from torch.nn import functional as F
from binocular import Rig,sample
from interception import rotate
from object_memory import DT

weights = torch.tensor(np.loadtxt(Path(__file__).with_name("odometry_detector.csv")),dtype=torch.float32)
kernel,bias,read,offset = weights.split([12*169,12,12,1])
centers = torch.cartesian_prod(*[torch.arange(32.,225.,32.)]*2)
patch = torch.cartesian_prod(*[torch.arange(-3.,4.)]*2)
search = torch.cartesian_prod(*[torch.arange(-2.,3.)]*2)
sign = torch.tensor([1.,-1.])


def detect(images):
    x = (F.avg_pool2d(images.mean(0)[None,None],2)-150)/40
    scores = F.conv2d(x,kernel.view(12,1,13,13),bias).relu()
    score = F.conv2d(scores,read.view(1,12,1,1),offset)[0,0]
    y,x = divmod(int(score.argmax()),score.size(1))
    if score[y,x]<2 or min(x,y,score.shape[1]-1-x,score.shape[0]-1-y)<1:
        return None
    w = score[y-1:y+2,x-1:x+2].flatten().softmax(0).view(3,3)
    return np.array([2*(x+6+float(w[:,2].sum()-w[:,0].sum()))+.5,
                     2*(y+6+float(w[2].sum()-w[0].sum()))+.5])


def view(image,uv):
    return sample(image[None],(uv.flatten(0,-2)[:,None]+patch-127.5)/128).view(*uv.shape[:-1],-1)


def triangulate(images,rig,pose,sites=centers):
    # Small patch approximation to epipolar projection for parallel cameras.
    f = rig.focal
    rot = rig.camera(pose,-1)
    rays = torch.cat([torch.ones(len(sites),1),(sites-127.5)*sign/f],1)
    d = torch.arange(22.)[None,:,None]
    other = rays[:,None]-d*rot[1]/f
    uv = 127.5+other[...,1:]*sign*f/other[...,:1]
    ref = view(images[0],sites)
    warped = view(images[1],uv)
    error = (warped-ref[:,None]).abs().mean(2)
    best,k = error.min(1)
    i = torch.arange(len(k))
    rival = error.masked_fill((d[...,0]-k[:,None]).abs()<=1,1e4).amin(1)
    step = torch.where(error[i,(k+1).clamp_max(21)]<error[i,k-1],1,-1)
    base = warped[i,k]
    slope = warped[i,(k+step).clamp(0,21)]-base
    energy = slope.square().mean(1)
    sub = k+step*(((ref-base)*slope).mean(1)/energy.clamp_min(1)).clamp(0,.75)
    valid = (k>0)&(k<21)&(best<.77*rival)&(best<14)&(energy>7)&(sub>.7)
    return rays[valid].numpy(),(f*rig.baseline/sub[valid]).numpy(),ref[valid],sites[valid].numpy()


def track(ref,image,predicted):
    uv = torch.as_tensor(predicted,dtype=torch.float32)
    patches = view(image,uv[:,None]+search)
    cost = (patches-ref[:,None]).abs().mean(-1)
    best,k = cost.min(1)
    idx = torch.arange(len(k))
    chosen = patches[idx,k]
    dx = (patches[idx,(k+5).clamp_max(24)]-patches[idx,k-5])*.5
    dy = (patches[idx,(k+1).clamp_max(24)]-patches[idx,k-1])*.5
    grad = torch.stack([dx,dy],2)
    H = grad.transpose(1,2)@grad
    det = H[:,0,0]*H[:,1,1]-H[:,0,1].square()
    rhs = (grad.transpose(1,2)@(ref-chosen)[:,:,None])[:,:,0]
    sub = torch.stack([H[:,1,1]*rhs[:,0]-H[:,0,1]*rhs[:,1],
                       H[:,0,0]*rhs[:,1]-H[:,1,0]*rhs[:,0]],1)/det.clamp_min(1)[:,None]
    valid = (search[k].abs().amax(1)<2)&(best<13)&(det>1e5)&(sub.abs().amax(1)<1)
    return (search[k]+sub).numpy(),valid.numpy()


def solve(J,residual):
    # Robust local translation update with gyro-constrained rotation.
    correction = np.zeros(3)
    if len(J)<7:
        return correction
    for _ in range(3):
        error = residual-J@correction
        weight = 1/(1+(np.linalg.norm(error,axis=1)/.45)**2)
        A = (J*weight[:,None,None]).reshape(-1,3).T
        correction = np.linalg.solve(A@J.reshape(-1,3)+np.eye(3)*500,A@residual.ravel())
    return correction if np.linalg.norm(correction)<.045 else np.zeros(3)


class Odometry:
    def __init__(self,optics,reacquire=False):
        self.recognition = None
        if reacquire:
            from reacquire import Recognition
            self.recognition = Recognition()
        self.rig = Rig(*optics)
        if self.rig.toe!=0:
            raise ValueError("Fast stereo requires parallel eyes")
        self.R = np.eye(3)
        self.x = np.zeros(3)
        self.v = np.zeros(3)
        self.gyro = None
        self.keyframes = deque(maxlen=2)
        self.tick = -1
        self.mount = np.array([.12,-self.rig.baseline/2,.02])
        self.landmarks = self.refined = 0
        self.scans = None
        self.sightings = deque(maxlen=9)
        self.speed = self.raw = None
        self.state = "unknown"
        self.points = None
        self.sector = None
        self.descriptor = None
        self.retina = None
        self.raw_keys = deque(maxlen=2)
        self.inspect_ray = self.pin = None

    @torch.no_grad()
    def step(self,eyes,pose,sensors,raw_eyes=None,pending=None):
        self.pose,self.left = pose,eyes[0]
        self.tick += 1
        g = np.asarray(sensors[5:8],float)
        if self.gyro is not None:
            self.R = self.R@rotate(.5*DT*(g+self.gyro))
            a = self.R@sensors[2:5]-[0.,0.,9.81]
            self.x += DT*(self.v+.5*DT*a)
            self.v += DT*a
        self.gyro = g
        images = torch.tensor(eyes,dtype=torch.float32)
        if self.retina is not None:
            self.raw_eyes = torch.tensor(raw_eyes,dtype=torch.float32)
            # The native fovea spans multiple detector scales. Search the pooled
            # retinal pyramid first, then retain full sampling for small disks.
            reduced = F.avg_pool2d(self.raw_eyes,2)
            pixel = detect(reduced)
            if pixel is not None:
                pixel = 2*pixel+.5
            else:
                pixel = detect(self.raw_eyes)
            if pixel is not None:
                pixel = native.bearing(pixel,self.retina)
        else:
            pixel = detect(images)
        # Join this observation's job before updating any target state.
        self.wait_ms = 0.
        hint = None
        if pending is not None:
            waiting = perf_counter()
            hint = pending.result()[0]
            self.wait_ms = 1000*(perf_counter()-waiting)
        # Check the existing trajectory gate without updating its history twice.
        self.reason = "no cue"
        self.source = "current" if pixel is not None else "none"
        if hint is not None:
            if self.recognition is not None and self.recognition.near:
                self.reason = "near search"
            elif self.project_target(hint,pose) is None:
                self.reason = "trajectory gate"
            elif pixel is not None and np.linalg.norm(pixel-hint)<8:
                self.reason = "agree, keep refined center"
            else:
                pixel = hint
                self.source = "temporal"
                self.reason = "far cue"
        if self.tick%3==0:
            self.update(images,pose,pixel)
        point = self.target(pixel,pose)
        self.observed = pixel if point is not None else None
        if self.recognition is not None:
            self.recognition.step(self,self.raw_eyes if self.retina else images,pose,hint)
            if self.recognition.bearing is not None:
                self.source = "guided near" if self.recognition.guided else "near"
                if hint is not None:
                    self.reason = self.source
            elif self.observed is None:
                self.source = "none"
        return point

    def update(self,images,pose,pixel):
        rig = self.rig
        f = rig.focal
        self.sites = centers
        if self.sector is not None:
            from active import sites,direction
            self.sites = sites(images[0],rig,pose,self.sector,self.inspect_ray)
            rays_body = direction@rig.camera(pose,-1).numpy()
            pixels = 127.5+rays_body[:,1:]*[f,-f]/rays_body[:,:1].clip(.1)
            patches = view(images[0],torch.tensor(pixels,dtype=torch.float32))
            self.texture = (patches.std(1)/32).clamp_max(1).numpy()
        if self.pin is not None:
            from fixation import project
            projection = project(self,self.pin)
            if projection is not None:
                center = torch.as_tensor(projection[1][0],dtype=torch.float32)
                if (self.sites-center).square().sum(1).min()>1:
                    self.sites = self.sites.clone()
                    self.sites[-1] = center
        if self.retina:
            rays,z,uv = native.triangulate(self.raw_eyes,rig,pose,self.sites,self.retina)
            # Existing temporal LK correction still operates in pinhole coordinates.
            ref = view(images[0],torch.from_numpy(uv)) if len(z) else None
        else:
            rays,z,ref,uv = triangulate(images,rig,pose,self.sites)
        R = self.R@rig.camera(pose,-1).numpy()
        x = self.x+self.R@self.mount
        self.landmarks = self.refined = 0
        static = np.ones(len(z),bool) if pixel is None else np.linalg.norm(uv-pixel,axis=1)>16
        self.adjusted = np.zeros(len(z),bool)
        refined = z.copy()
        if len(z) and self.keyframes:
            old,origin,Q = self.keyframes[0]
            ray = rays@R.T@Q
            baseline = (x-origin)@Q
            p = ray*z[:,None]+baseline
            scale = np.array([f,-f])
            unit = p[:,1:]/p[:,:1].clip(.1)
            predicted = 127.5+unit*scale
            good = static&(p[:,0]>.5)&(abs(predicted-127.5).max(1)<121)
            delta,valid = track(ref,old,predicted)
            good &= valid
            J = np.concatenate([-unit[:,:,None],np.broadcast_to(np.eye(2),(len(z),2,2))],2)
            J *= scale[None,:,None]/p[:,:1,None].clip(.1)
            correction = .15*solve(J[good],delta[good])
            self.landmarks = int(good.sum())
            self.x += Q@correction
            self.v += .15*(Q@correction)/(DT*3*len(self.keyframes))
            x += Q@correction
            residual = delta-J@correction
            slope = J@(baseline+correction)*z[:,None]
            power = (slope*slope).sum(1)
            change = (slope*residual).sum(1)/power.clip(1)
            perp = residual-slope*change[:,None]
            use = good&(power>(1.5*f*rig.baseline)**2)&(np.linalg.norm(perp,axis=1)<.6)
            use &= (abs(change)*f*rig.baseline<.55)&(abs(change*z)<.5)
            refined[use] = 1/(1/z[use]+.7*change[use])
            self.refined = int(use.sum())
            if self.descriptor is not None:
                self.adjusted = self.descriptor.refine(
                    self.raw_eyes[0] if self.retina else images[0],
                    self.raw_keys[0] if self.retina else old,uv,ray,baseline+correction,
                    rig,refined,static,self.retina)
                self.refined = int((self.adjusted|use).sum())
        self.static_uv = uv[static]
        self.scans = uv,z,refined
        self.points = (rays[static]*refined[static,None])@rig.camera(pose,-1).numpy().T+self.mount
        if self.retina:
            self.raw_keys.append(self.raw_eyes[0])
        self.keyframes.append((images[0].clone(),x,R))

    def project_target(self,pixel,pose):
        if pixel is None:
            return None
        ray = np.r_[1.,(pixel-127.5)*[1,-1]/self.rig.focal]
        local = self.rig.camera(pose,0).numpy()@ray
        world = self.R@local
        origin = self.x+self.R@np.array([.12,0,.02])
        if world[0]<.45 or origin[0]>5.5:
            return None
        # Familiar sphere range prior shared with the interception controller.
        point = origin[1:]+world[1:]*(6.8-origin[0])/world[0]
        if self.sightings:
            tick,last,_ = self.sightings[-1]
            if self.tick-tick<=5 and np.linalg.norm(point-last)>.18+.11*(self.tick-tick):
                return None
        return point,ray

    def target(self,pixel,pose):
        self.state = "unknown"
        self.speed = self.raw = None
        projected = self.project_target(pixel,pose)
        if projected is None:
            return None
        point,ray = projected
        if self.sightings and self.tick-self.sightings[-1][0]>5:
            self.sightings.clear()
        self.sightings.append((self.tick,point,6.8*ray[1]))
        if len(self.sightings)>=5:
            ticks,points,raw = zip(*self.sightings)
            t = (np.array(ticks)-np.mean(ticks))*DT
            slope = t/(t@t)
            self.speed = float(slope@np.array(points)[:,0])
            self.raw = float(slope@raw)
            self.state = "still" if abs(self.speed)<.34 else ("right" if self.speed>0 else "left")
        return point
