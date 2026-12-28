"""Bounded fixation of a static surface during a pectoral inspection."""
import numpy as np


def project(o,point):
    # Parallel stereo rig. Coordinates are in the odometry frame.
    body = (point-o.x)@o.R-o.mount
    stereo = np.stack((body,body-[0.,o.rig.baseline,0.]))
    camera = stereo@o.rig.camera(o.pose,-1).numpy()
    if camera[:,0].min()<.35:
        return None
    uv = 127.5+camera[:,1:]*[o.rig.focal,-o.rig.focal]/camera[:,:1]
    if not np.all((uv>=6)&(uv<=249)):
        return None
    return body,uv


def feature(image,uv,encoder=None):
    x,y = np.rint(uv).astype(int)
    if encoder is not None:
        import torch
        from descriptor import patches
        with torch.no_grad():
            patch = patches(torch.from_numpy(np.array(image,copy=True)),torch.tensor(uv,dtype=torch.float32))
            return encoder(patch)[0].numpy() if patch.std()>3 else None
    patch = image[y-4:y+5,x-4:x+5].astype(float)
    patch -= patch.mean()
    scale = np.linalg.norm(patch)
    return patch/scale if scale>27 else None


class Fixation:
    def __init__(self):
        self.point = self.stats = None
        self.ready = False

    def release(self,q,o,reason):
        if self.stats is not None:
            self.stats["end"] = reason
        self.ready = False
        self.point = o.pin = q.target = q.aim = q.ray = None

    def direct(self,q,o,step,protected,pursue,stats):
        self.stats = None
        if self.point is None:
            q.direct(o,protected,pursue,stats)
            if (q.ray is None or pursue or o.tick<18 or o.tick%3 or o.tick-step.start<24):
                self.ready = False
                return
            self.point = q.target.copy()
            self.began = o.tick
            self.bad = 0
            self.stroke = None
            self.viewed = self.support = False
            self.ref = None
        self.stats = dict(project=q.projects,phase="aim")
        if protected or pursue:
            self.release(q,o,"priority")
        else:
            self.track(q,o,step)
        if stats is not None:
            stats.update(details=len(q.detail),investigations=q.projects,
                         viewpoints=q.views,supported=q.confirmations,angle=q.angle)

    def track(self,q,o,step):
        scan = o.tick%3==0
        if scan:
            self.bad = self.bad+1 if o.landmarks<3 else 0
        if self.bad>=3:
            return self.release(q,o,"tracking")
        if self.stroke is None and o.tick-self.began>9:
            return self.release(q,o,"aim timeout")
        projected = project(o,self.point)
        if projected is None:
            return self.release(q,o,"overlap")
        body,uv = projected
        origin = o.x+o.R@o.mount
        # Prefer a measured surface inside the uncertain box as the anchor.
        # A weak cell without an endpoint can still be surveyed.
        if scan and self.stroke is None:
            points = q.history[-1][1]
            if len(points):
                p = points[np.linalg.norm(points-q.target,axis=1).argmin()]
                if np.max(abs(p-q.target))<=q.parent[2]*.5:
                    hit = project(o,p)
                    if hit is not None:
                        self.point = p.copy()
                        body,uv = hit
        error = float(np.linalg.norm(uv[0]-127.5))
        self.stats.update(pixel=uv[0].tolist(),error=error)
        q.ray = body/body[0]
        mid = body-[0.,o.rig.baseline/2,0.]
        q.aim = np.degrees([np.arctan2(mid[1],mid[0]),np.arctan2(mid[2],np.hypot(*mid[:2]))])
        o.pin = self.point.copy()
        self.ready = error<=28
        if self.stroke is None and scan and self.ready:
            self.initial = origin.copy()
            self.ref = feature(o.left,uv[0],getattr(o,"descriptor",None))
            self.first = self.point-origin
            self.first /= np.linalg.norm(self.first)
        if self.stroke is None:
            return
        age = o.tick-self.stroke
        delta = origin-self.initial
        baseline = float(np.linalg.norm(delta-self.first*(delta@self.first)))
        ray = self.point-origin
        q.angle = float(np.degrees(np.arccos(np.clip(ray@self.first/np.linalg.norm(ray),-1,1))))
        self.stats.update(phase="stroke" if step.demand else "coast",baseline=baseline,age=age)
        if scan and baseline>=.08 and q.angle>=3:
            if not self.viewed:
                self.viewed = True
                q.views += 1
            points = q.history[-1][1]
            if not self.support and np.any(np.linalg.norm(points-q.target,axis=1)<q.parent[2]):
                q.confirmations += 1
                self.support = True
            # The pinned sample is already fused by Spatial. Never vote twice.
            if self.ref is not None and self.support and len(points):
                current = feature(o.left,uv[0],getattr(o,"descriptor",None))
                p = points[np.linalg.norm(points-self.point,axis=1).argmin()]
                hit = project(o,p)
                if (current is not None and (self.ref*current).sum()>=.78 and
                        np.linalg.norm(p-self.point)<min(.16,q.parent[2]) and hit is not None
                        and np.linalg.norm(hit[1]-uv,axis=1).max()<=3):
                    return self.release(q,o,"matched")
        if age>=18:
            self.release(q,o,"timeout")
