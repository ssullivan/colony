"""Egocentric multi-scale evidence and route graph in the odometry frame."""
import numpy as np
import control_fast as fast
import torch

SCALES = (.05,.15,.50)
RANGES = (1.,4.,12.)


class Grid:
    # Tagged rolling buffer. A tag prevents aliasing when the swimmer travels.
    def __init__(self,size,radius):
        self.size,self.radius = size,radius
        self.n = int(np.ceil(2*radius/size))+4
        self.tag = np.full((self.n**3,3),-100000,dtype=np.int32)
        self.value = np.zeros(self.n**3,dtype=np.float32)
        self.time = np.full(self.n**3,-100000,dtype=np.int32)
        self.active = set()
        self.steps = np.arange(size,radius,size)
        self.fast = fast.enabled('map')

    def index(self,keys):
        a,b,c = (keys%self.n).T
        return (a*self.n+b)*self.n+c

    def fuse(self,origin,points,t):
        if not len(points):
            return
        rays = points-origin
        length = np.linalg.norm(rays,axis=1)
        direction = rays/np.maximum(length[:,None],1.e-6)
        steps = self.steps
        i,j = np.where(steps[None,:]<length[:,None]-1.5*self.size)
        free = origin+direction[i]*steps[j,None]
        solid = points[length<=self.radius]
        # One vote per cell per scan. Surface evidence wins within a scan.
        keys = np.floor(np.concatenate((solid,free))/self.size).astype(np.int32)
        ids,first = np.unique(self.index(keys),return_index=True)
        k = keys[first]
        old = self.value[ids]*np.exp2((self.time[ids]-t)/100.)
        old[(self.tag[ids]!=k).any(1)] = 0
        self.value[ids] = np.clip(old+np.where(first<len(solid),1.,-.45),-3.,4.)
        self.tag[ids],self.time[ids] = k,t
        self.active.update(ids.tolist())

    def read(self,x,t,inner):
        if self.fast:
            return fast.read_grid(self,x,t,inner)
        ids = np.fromiter(self.active,dtype=np.int32)
        pos = (self.tag[ids]+.5)*self.size
        r = np.linalg.norm(pos-x,axis=1)
        age = t-self.time[ids]
        valid = (age<300)&(r<=self.radius+.25)
        self.active.difference_update(ids[~valid].tolist())
        mask = valid&(r<=self.radius)&(r>inner)
        weight = self.value[ids[mask]]*np.exp2(-age[mask]/100.)
        return pos[mask],weight,age[mask]


class Spatial:
    def __init__(self):
        self.reliability = None
        self.inspect = None
        self.grids = [Grid(s,r) for s,r in zip(SCALES,RANGES)]
        self.nodes,self.links,self.hazards = [],{},[]
        self.current = None
        self.pos = np.zeros(3)
        self.R = np.eye(3)
        self.cells = []
        self.landmarks = np.empty((0,3))
        self.points = torch.empty(0,3)
        self.avoid = torch.empty(0,3)
        self.features = {}
        self.tick = 0
        self.changed = False
        self.route = None

    def visit(self,escape):
        # Reuse nearby places on a return. Only measured traversals form links.
        if self.current is None or np.linalg.norm(self.nodes[self.current]-self.pos)>.7:
            d = np.linalg.norm(np.asarray(self.nodes).reshape(-1,3)-self.pos,axis=1)
            if len(d) and d.min()<.36:
                node = int(d.argmin())
            else:
                node = len(self.nodes)
                self.nodes.append(self.pos.copy())
                self.hazards.append(0.)
            if self.current is not None:
                pair = tuple(sorted((self.current,node)))
                count,length = self.links.get(pair,(0,0.))
                self.links[pair] = (count+1,float(np.linalg.norm(self.nodes[self.current]-self.nodes[node])))
            self.current = node
        if escape:
            self.hazards[self.current] = 1.

    def step(self,o,escape=False):
        self.tick,self.pos,self.R = o.tick,o.x.copy(),o.R.copy()
        self.visit(escape)
        rec = o.recognition
        if o.tick%3==0:
            p = o.points
            valid = np.isfinite(p).all(1)&(p[:,0]>.15)
            # Mask a visually confirmed sphere using its apparent size.
            if rec is not None and rec.bearing is not None:
                yaw,pitch = rec.bearing
                ray = np.array([np.cos(yaw)*np.cos(pitch),np.sin(yaw)*np.cos(pitch),np.sin(pitch)])
                v = p-[.12,0.,.02]
                valid &= (v@ray)<np.linalg.norm(v,axis=1)*np.cos(np.arctan((rec.radius+6)/o.rig.focal))
            world = p[valid]@self.R.T+self.pos
            self.cells = []
            remembered = []
            for grid,inner in zip(self.grids,(0.,1.,4.)):
                grid.fuse(self.pos+self.R@o.mount,world,o.tick)
                xyz,w,age = grid.read(self.pos,o.tick,inner)
                if self.reliability is not None and len(w):
                    w = self.reliability.correct(xyz,w,age,grid.size,self.pos)
                self.cells.append((xyz,w,age))
                # Require multiple supporting scans. Keep raw recent points
                # in the original safety planner independently.
                keep = (w>1.35)&(age<=90)
                remembered.append(xyz[keep])
            if self.inspect is not None:
                self.inspect.scan(self,self.pos+self.R@o.mount,world)
                detail = self.inspect.detail
                remembered.append(detail[detail[:,4]>1.35,:3])
            self.landmarks = np.concatenate(remembered)
            # Store a compact constellation of confirmed surfaces at each
            # place. These survive eviction from the local voxel buffers.
            if len(self.landmarks):
                r = np.linalg.norm(self.landmarks-self.nodes[self.current],axis=1)
                samples = self.landmarks[r.argsort()[:16]]
                if len(samples)>=len(self.features.get(self.current,())):
                    self.features[self.current] = samples.copy()
        relative = (self.landmarks-self.pos)@self.R
        if len(relative):
            dist = np.linalg.norm(relative,axis=1)
            relative = relative[dist.argsort()[:64]]
            relative = relative[np.linalg.norm(relative,axis=1)<2.8]
        self.points = torch.tensor(relative,dtype=torch.float32)
        risky = [q for i,q in enumerate(self.nodes) if self.hazards[i] and i!=self.current]
        self.avoid = torch.tensor((np.asarray(risky).reshape(-1,3)-self.pos)@self.R,dtype=torch.float32)

    def score(self,paths,base):
        score = base
        if len(self.points):
            d = torch.cdist(paths.flatten(0,1),self.points).amin(1).view(paths.shape[:2])
            # Softer than immediate stereo. Memory alone never overrides escape.
            decay = .95**torch.arange(paths.shape[1])
            score = score-6.*(((.39-d)/.24).clamp(0,1)*decay).amax(1)
        if len(self.avoid):
            d = torch.cdist(paths[:,::4].reshape(-1,3),self.avoid).view(len(paths),-1)
            score = score-2.*((.65-d.amin(1))/.65).clamp(0,1)
        winner = int(score.argmax())
        self.changed = winner!=int(base.argmax())
        self.route = paths[winner].detach().numpy()@self.R.T+self.pos
        return score
