"""Local performance estimates using only IMU, motor readings and efference copies."""
from collections import deque
import math
import numpy as np
import torch

from body import DT
from course_hold import InertialTrack,DECAY
from speed_estimate import resistance,terminal,SpeedEstimate
from surge import demand,ECONOMY,MAXIMUM


class Envelope:
    flows = np.linspace(-.12,.12,25)[:,None]

    def __init__(self,pilot,policy=None,planning=False):
        self.pilot,self.body = pilot,pilot.net
        self.policy,self.planning = policy,planning
        self.track = InertialTrack()
        self.samples = deque(maxlen=32)
        self.lateral = deque(maxlen=30)
        self.pending = deque([0.]*5,maxlen=5)
        self.commands = deque([0.]*5,maxlen=5)
        self.lag_error = np.zeros(5)
        self.delay = 0
        self.strength = self.scale = 1.
        self.current = self.side_current = 0.
        self.motor = None
        self.speed = self.side = self.fin = 0.
        self.tick = self.updated = 0
        self.quality = 0.
        self.top = terminal(1.,0.)
        self.nominal = SpeedEstimate.sustainable(self)
        self.limit = self.top if policy else self.nominal
        self.mode = 'rest'
        self.measures = {}
        self._drives = {}

    def sent(self,thrust,fin):
        self._launch = None
        self.commands.append(float(thrust))
        self.pending.append(float(fin))

    @property
    def confidence(self):
        return self.quality*math.exp(-max(0,self.tick-self.updated-5)/24)

    @property
    def yaw_limit(self):
        # The adaptive steering loop identifies the gain at the hard stop.
        return (820/440)*min(1.,self.pilot.adapter.gain)

    def observe(self,sensors):
        self._drives.clear()
        self._launch = None
        self.tick += 1
        old = self.track.velocity.copy()
        frame = self.track.R
        self.track.update(sensors)
        v = self.track.velocity
        self.speed,self.side = map(float,(v@self.track.R)[:2])
        motor = float(sensors[11])
        prior,self.motor = self.motor,motor
        if prior is not None:
            echo = (motor-DECAY*prior)/(1.-DECAY)
            self.lag_error *= .84
            self.lag_error += (echo-np.asarray(self.commands)[::-1])**2
            if self.lag_error[self.delay]>self.lag_error.min()+.015:
                self.delay = int(self.lag_error.argmin())
            self.fin = DECAY*self.fin+(1-DECAY)*self.pending[-1-self.delay]
            speed,side = (.5*(old+v)@frame)[:2]
            force,lateral = (.9*(v-old)@frame/DT)[:2]
            if np.linalg.norm(self.track.gyro)<.85 and abs(force)<4.5:
                self.samples.append((self.tick,speed,2.1*(.37*prior+.63*motor),force))
                self.fit()
                if abs(lateral)<4. and abs(side)<.6:
                    self.lateral.append((self.tick,side,self.fin,lateral))
                    self.fit_side()
        self.profile()

    def fit(self):
        if len(self.samples)<5:
            return
        t,v,u,y = np.array(self.samples).T
        x = resistance(v-self.flows)
        w = np.exp((t-self.tick)/13.)
        if w.sum()<3.5:
            return
        if self.updated and len(t)>5 and t[-1]-t[-4]==3:
            diff = self.strength*u[-4:]-self.scale*resistance(v[-4:]-self.current)-y[-4:]
            if diff.min()>.19 or diff.max()<-.19:
                while len(self.samples)>4:
                    self.samples.popleft()
                self.quality *= .25
                return
        # Regularized two-coefficient fit per candidate along-track current.
        # Preserve the previous thrust calibration at unexcited steady speeds.
        aa = (w*u)@u+.06
        ab = -x@(w*u)
        bb = (x*x)@w+.001
        ya = (w*y)@u+.06*self.strength
        yb = -x@(w*y)+.001*self.scale
        det = aa*bb-ab**2
        gain = ((ya*bb-yb*ab)/det).clip(.55,1.45)
        drag = ((yb-gain*ab)/bb).clip(.4,2.8)
        residual = u*gain[:,None]-x*drag[:,None]-y
        loss = (residual**2)@w+.06*(gain-self.strength)**2+.08*self.flows[:,0]**2
        j = int(loss.argmin())
        rms = math.sqrt(loss[j]/w.sum())
        if rms>.13:
            self.quality *= .9
            return
        self.strength = float(gain[j])
        if max(abs(v))>.25:
            self.scale = float(drag[j])
            self.current = float(self.flows[j,0])
        self.top = terminal(self.scale/self.strength,self.current)
        self.limit = self.top if self.policy else self.old_limit()
        self.quality = min(1.,float(w.sum())/9)*min(1.,float(max(abs(v)))/.65)*math.exp(-rms/.10)
        self.updated = self.tick

    def old_limit(self):
        # At equilibrium a weaker tail requires a proportionally larger command.
        v = np.linspace(.2,self.top,80)
        req = resistance(v-self.current)*self.scale/(2.1*self.strength)
        u = self.legacy(v,req,np.full_like(v,1.6))
        return float(v[np.argmin(abs(u-req))])

    def fit_side(self):
        if len(self.lateral)<4:
            return
        t,v,fin,y = np.array(self.lateral).T
        x = v-self.flows
        x = x*(3.+1.8*abs(x))*self.scale
        force = 1.55*fin
        w = np.exp((t-self.tick)/10.)
        # Use the shared thrust estimate when there are no lateral strokes.
        g = ((x+y)@(w*force)+.15*self.strength)/((force*w)@force+.15)
        g = g.clip(.55,1.45)
        err = ((g[:,None]*force-x-y)**2)@w+.15*(g-self.strength)**2
        k = int(err.argmin())
        self.side_current = float(self.flows[k,0])
        self.side_gain = float(g[k])

    def legacy(self,v,m,u):
        first,_,last = self.body.swim
        return (np.tanh(np.stack((v,u,m),-1)@first.weight.detach().numpy().T+
                        first.bias.detach().numpy())@last.weight.detach().numpy()[0]+
                float(last.bias.detach()[0])).clip(-1.,1.)

    def forecast(self,requests):
        """Predict the requested controls, including already-issued delayed actions.

        NaN denotes an unpowered tail. All columns share the current observer.
        """
        if getattr(self,'fast_launch',False):
            from launch_physics import bank
            return bank(self).predict(requests)
        commands = np.array(requests,dtype=float)
        free = np.isnan(commands)
        commands[free] = 0.
        v = np.full(len(commands),self.speed)
        m = np.full_like(v,self.motor)
        queue = deque(list(self.commands)[-self.delay:] if self.delay else [])
        speed = np.empty_like(commands)
        if self.policy is not None:
            w,b,q,d = [p.detach().numpy() for p in self.policy.gains.parameters()]
            # Full-thrust columns bypass the gain network for every path.
            # Keep advancing motor lag, delay and hydrodynamics as usual.
            full = np.all(commands>=1.59,axis=0)
            economy = np.isclose(commands,.8)
            goal = np.where(economy,.5*self.top,commands.clip(-self.top,self.top))
            trim = (self.scale*resistance(goal-self.current)/(2.1*self.strength)).clip(-1,1)
            x = np.empty((len(v),6))
            x[:,3:5] = self.scale/self.strength,self.delay/4
        else:
            w,b,q,d = [p.detach().numpy() for p in self.body.swim.parameters()]
        for i,u in enumerate(commands.T):
            if self.policy is None:
                tail = (np.tanh(np.column_stack((v,u,m))@w.T+b)@q[0]+d[0]).clip(-1.,1.)
                tail = np.where(u<0,np.minimum(tail,.6*u),tail)
            elif full[i]:
                tail = 1.
            else:
                e = goal[:,i]-v
                t = trim[:,i]
                x[:,0],x[:,1],x[:,2],x[:,5] = abs(e),abs(t),abs(m),economy[:,i]
                kp,kd = (1./(1.+np.exp(-(np.tanh(x@w.T+b)@q.T+d)))).T
                tail = np.where(u>=1.59,1.,(t+5*kp*e-1.25*kd*(m-t)).clip(-1.,1.))
            queue.append(np.where(free[:,i],0.,tail))
            m = DECAY*m+(1.-DECAY)*queue.popleft()
            v += DT*(2.1*self.strength*m-self.scale*resistance(v-self.current))/.9
            speed[:,i] = v
        return speed

    def responses(self,drives):
        key = (drives.shape,drives.numpy().tobytes())
        if key not in self._drives:
            self._drives[key] = drives.new_tensor(self.forecast(drives.numpy()))
        return self._drives[key]

    def profile(self):
        # Parallel full effort, opposed thrust, coasting and reverse tests.
        v = np.array([self.speed]*4)
        m = np.full(4,self.motor)
        u = np.array([1.,-1.,0.,-1.])
        stop = reverse = None
        distance = np.zeros(4)
        trail = []
        self.passive = []
        for i in range(60):
            m = DECAY*m+(1.-DECAY)*(u if i>=self.delay else self.commands[-self.delay+i])
            a = (2.1*self.strength*m-self.scale*resistance(v-self.current))/.9
            if i==0:
                acceleration = float(a[0])
            next_v = v+DT*a
            distance += .5*DT*(v+next_v)
            v = next_v
            self.passive.append(float(v[2]))
            if stop is None and v[1]<=0.:
                stop = (max(0.,float(distance[1])),(i+1)*DT)
            if reverse is None and v[3]<=-.2:
                reverse = (i+1)*DT
            if i in (4,9,19,39,59):
                trail.append([round(float(v[0]),4),round(float(v[2]),4)])
            if i==19:
                coast = float(distance[2])
        self.measures = dict(stop_m=stop[0] if stop else None,stop_s=stop[1] if stop else None,
            reverse_s=reverse,glide_m=coast,acceleration=acceleration,response=trail,
            turn_radius_m=abs(self.speed)/self.yaw_limit,
            side_accel=1.55*getattr(self,'side_gain',self.strength)/.9)

    @torch.no_grad()
    def command(self,request,objective=None,fraction=None):
        goal,self.mode = demand(request,self.top,objective,fraction)
        if self.mode==MAXIMUM:
            return 1.
        args = torch.tensor([self.speed,self.motor,goal,self.scale,self.current,self.strength,
                             self.delay,self.mode==ECONOMY],dtype=torch.float32)
        return float(self.policy(*args.unbind()))

    def travel(self,eta,distance):
        cruise = np.maximum(0.,distance-.5)
        return np.maximum(.05,eta+cruise*(1/self.limit-1/self.nominal))

    def stats(self):
        return dict(self.measures,scale=self.scale,current_mps=self.current,full_mps=self.top,
                    cruise_mps=self.limit,nominal_mps=self.nominal,effort=self.mode,
                    speed=self.speed,strength=self.strength,side_flow=self.side_current,
                    delay_ms=self.delay*50,confidence=self.confidence,
                    age=self.tick-self.updated if self.updated else None)
