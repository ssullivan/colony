"""A separately trained pectoral stabilizer for the 20 Hz adaptive body pilot."""
from pathlib import Path
import hashlib
import math
import numpy as np
import torch
from torch import nn
from body import DT

DECAY = math.exp(-DT/.09)
MAX_FIN = .85
# Discrete yaw response from Body.reference. Sum the remaining rotation
# assuming no new steering commands, with trapezoidal integration of rates.
A, B = .68835, .39938


def remaining_yaw(rate,motor):
    return DT*((.5+A/(1-A))*rate+
               B/((1-DECAY)*(1-A))*motor)


class CourseNet(nn.Module):
    """Odd symmetry makes left/right mirror images and preserves zero trim."""
    def __init__(self,width=1):
        super().__init__()
        self.policy = nn.Sequential(nn.Linear(5,16*width,bias=False),nn.Tanh(),
                                    nn.Linear(16*width,1,bias=False),nn.Tanh())

    def forward(self,offset,side_speed,fin,turn_speed,yaw_speed):
        x = torch.stack((15*offset,5*side_speed,fin,turn_speed,yaw_speed),-1)
        return MAX_FIN*self.policy(x).squeeze(-1)


def body_hash(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load_course(path,body):
    state = torch.load(path,map_location='cpu',weights_only=True)
    if state.get('version')!=1 or state.get('body')!=body_hash(body):
        raise ValueError('Course checkpoint requires its original body pilot')
    with torch.random.fork_rng(devices=[]):
        net = CourseNet(state.get('width',1))
    net.load_state_dict(state['model'])
    return net.eval().requires_grad_(False)


class InertialTrack:
    """Velocity in reset coordinates from an initially level body at rest."""
    def __init__(self):
        self.velocity = np.zeros(3)
        self.R = np.eye(3)
        self.gyro = self.field = None

    def update(self,sensors):
        from interception import rotate
        w = np.asarray(sensors[5:8],float)
        magnetic = np.asarray(sensors[8:11],float)
        strength = np.linalg.norm(magnetic)
        if self.gyro is not None:
            # Six physics substeps per sensor tick, sampling end rates.
            self.R = self.R@rotate(DT*(5*self.gyro+7*w)/12)
        if strength>1.e-9:
            unit = magnetic/strength
            if self.field is None:
                self.field = self.R@unit
            else:
                # Small-angle attitude correction from the measured field.
                self.R = rotate(np.cross(self.R@unit,self.field))@self.R
        self.gyro = w
        self.velocity += DT*(self.R@sensors[2:5]-[0.,0.,9.81])


class CourseHold(InertialTrack):
    """Short inertial track from a level start at rest, in the reset frame."""
    def __init__(self,net):
        super().__init__()
        self.net = net
        self.offset = self.fin = 0.
        self.last_side = None
        self.stats = None

    def sense(self,sensors):
        self.update(sensors)
        w = self.gyro
        angle = remaining_yaw(w[2],float(sensors[14]))
        forward,lateral = (self.velocity@self.R)[:2]
        side = math.cos(angle)*lateral-math.sin(angle)*forward
        return float(side),float(math.sin(angle)*forward),float(w[2]*forward)

    @torch.no_grad()
    def step(self,sensors,yaw,*,inspect=False,escape=False,demand=0.):
        side,turn,rate = self.sense(sensors)
        # Leave deliberate viewpoint changes and evasive actions alone.
        # A large turn releases the old line. Start on the new line when
        # the pilot releases the turn, even while the hull is still rotating.
        reason = ('escape' if escape else 'inspect' if inspect or demand else
                  'turn' if abs(yaw)>.2 else 'hold')
        if reason!='hold':
            self.offset = 0.
            self.last_side = None
            output = 0. if escape else float(demand)
        else:
            if self.last_side is not None:
                self.offset += .5*DT*(self.last_side+side)
                self.offset = max(-.16,min(.16,self.offset))*math.exp(-2*abs(yaw)*DT)
            self.last_side = side
            args = torch.tensor([self.offset,side,self.fin,turn,rate],dtype=torch.float32)
            output = float(self.net(*args.unbind()))
        self.fin = DECAY*self.fin+(1-DECAY)*output
        self.stats = dict(mode=reason,side_mps=side,offset_m=self.offset,fin=output)
        return output
