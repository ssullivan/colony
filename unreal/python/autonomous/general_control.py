"""Optional signed paint tracking and coordinated approach speed."""
from collections import deque
import json
import math
import numpy as np
import torch

from .adaptation import Correction, TIME
from .policy import DT
from .rotation_split import BASE, excluded
from .benchmark import fingerprint
from .train_general import expand

ARMS = ('baseline','broad','rotation','motion','combined')


class PhaseMemory:
    """Recursive circular state with local signed arc fits and rate uncertainty."""

    def __init__(self):
        self.history = deque(maxlen=34)
        self.tick = -1
        self.last = -1000
        self.rate = None
        self.confidence = 0.
        self.axis = None
        self.phase = np.array([1.,0.])

    def advance(self, normal):
        self.tick += 1
        if self.rate is not None:
            c,s = math.cos(self.rate*DT),math.sin(self.rate*DT)
            x,y = self.phase
            self.phase = np.array([c*x-s*y,s*x+c*y])
        if normal is not None and normal[0]<-.62 and np.isfinite(normal).all():
            if self.history and self.tick-self.history[-1][0]>3:
                self.history.clear()
            self.history.append((self.tick, *normal))
            if len(self.history)>=5:
                self.fit()
        age = (self.tick-self.last)*DT
        if self.rate is None or age>=8:
            self.confidence = 0.
            return None
        self.confidence = math.exp(-.5*(self.noise*age)**2)*min(1.,(8-age)/1.5)
        angle = math.atan2(self.phase[1],self.phase[0])
        return np.cos(angle+self.rate*TIME)

    def fit(self):
        points = np.asarray(self.history)
        time = (points[:,0]-self.tick)*DT
        centered = time-time.mean()
        transverse = points[:,2:]
        slope = centered@transverse/(centered@centered)
        norm = np.linalg.norm(slope)
        if not .25<norm<5:
            return
        axis = slope/norm
        angles = np.arctan2(transverse@axis,-points[:,1])
        rate = (angles@centered)/(centered@centered)
        phase = angles.mean()-rate*time.mean()
        residual = np.sqrt(np.mean((angles-phase-rate*time)**2))
        if residual>.052 or np.ptp(angles)<.14 or not .36<rate<4.6:
            self.noise = 1.
            return
        # Repeated sightings constrain the number of whole turns in a gap.
        # Only use this constraint when both rate and orientation agree.
        if self.rate is not None and self.axis@axis>.9 and abs(self.rate-rate)<.18*rate:
            previous = math.atan2(self.phase[1],self.phase[0])
            innovation = math.atan2(math.sin(phase-previous),math.cos(phase-previous))
            gap = (self.tick-self.last)*DT
            if gap>1 and abs(innovation)<.8:
                rate = .8*(self.rate+innovation/gap)+.2*rate
            elif gap<.16:
                rate = .8*self.rate+.2*rate
        self.axis = axis
        self.rate = float(rate)
        self.phase = np.array([math.cos(phase),math.sin(phase)])
        self.last = self.tick
        self.noise = max(.035,(residual+.012)/np.sqrt(centered@centered))


class General(Correction):
    def __init__(self,clock,arm,path):
        super().__init__(clock,False,path)
        self.arm = arm
        self.memory = PhaseMemory() if arm in ('rotation','combined') else None
        self.scale = 1.
        self.crossing = None
        self.diagnostics = []
        data = json.loads(path.read_text())
        if arm=='retained':
            learned = data['retained']
            if learned['parent']!=fingerprint(BASE) or not .88<=learned['scale']<=1.14:
                raise ValueError('Wrong rotation calibration')
            self.scale = learned['scale']
            self.memory = PhaseMemory()
        elif arm in ('broad','motion','combined'):
            meta = data['general']
            if (meta['parent']!=fingerprint(BASE) or meta['reserved']!=sorted(excluded())
                    or meta['kind']!=('broad' if arm=='broad' else 'motion')):
                raise ValueError('Mismatched drive or reserved bands')
        elif self.sha256!=fingerprint(BASE):
            raise ValueError('Expected original spin-drive-01')
        if arm in ('motion','combined'):
            self.crossing = expand(self.drive)
            self.crossing.load_state_dict({k:torch.tensor(v) for k,v in data['crossing_drive'].items()})
            if not all(torch.isfinite(p).all() for p in self.crossing.parameters()):
                raise ValueError('Non-finite crossing parameters')
            self.crossing.eval().requires_grad_(False)

    def predict(self,forecast,sample,forward,normal):
        curve = self.step(forecast.numpy(),sample,forward)
        confidence = max(0.,1.-(self.tick-1-self.last)*DT/3)
        if self.memory:
            corrected = self.memory.advance(normal)
            confidence = self.memory.confidence
            if corrected is not None:
                if self.scale!=1.:
                    age = (self.memory.tick-self.memory.last)*DT
                    x,y = self.memory.phase
                    adjusted = (age+TIME)*self.scale-age
                    corrected = np.cos(math.atan2(y,x)+self.memory.rate*adjusted)
                curve = (curve+confidence*(corrected-curve)).astype(np.float32)
        return torch.from_numpy(curve),confidence

    def request(self, pace, forecast, feedback):
        prediction,confidence = self.predict(forecast,pace.window[0].tolist(),pace.forward,pace.normal)
        x = torch.cat([prediction,feedback])
        speed = self.drive(x).squeeze(-1)
        if self.crossing is not None and pace.crossing is not None:
            offsets,lateral,gyro,closing = pace.crossing
            inputs = torch.cat([x,offsets.flatten(),lateral,gyro,x.new_tensor([closing,confidence,1.])])
            next_speed = self.crossing(inputs).squeeze(-1)
            # The lateral forecast and training rollouts end at three seconds.
            blend = float(np.clip((2.6-pace.gap)/.8,0,1))
            speed = speed+blend*(next_speed-speed).clamp(-.55,.55)
        self.diagnostics.append([float(confidence), self.memory.rate if self.memory else None,
                                 None if pace.normal is None else pace.normal.tolist()])
        return speed,prediction
