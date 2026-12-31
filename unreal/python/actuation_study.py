"""Scripted conditions for the private Unreal worker. No policy inputs."""
from collections import deque
from contextlib import contextmanager
import mmap
import numpy as np
from bridge import Colony,SIZE
from school import start,PANEL
from check_targets import panel
import projection

PATHS = ('crossings','zigzag','rectangle','pulse','medium','spin0','spin1','spin2','spin3',
         'spinTilt','spinH','spinV','spinRingH','spinRingV',
         'varSpinH','varSpinV','varSpinRingH','varSpinRingV','varSpinD')
# Resistance %, tail and paired fin force %, additional XYZ current (cm/s),
# steering gain and transport delay (50 ms ticks).
NORMAL = (100,100,0,0,0,1.,0)
LIGHT = (50,130,-3,2,1,1.6,1)
HEAVY = (250,70,3,-4,-1,.6,4)
MILD = (80,90,-4,-3,0,.85,2)
THICK = (165,115,2,4,1,1.2,3)


def tokens(path,condition):
    scale,power,x,y,z,_,_ = condition
    return (PATHS.index(path),scale+(power<<16),x+128+((y+128)<<8)+((z+128)<<16))


def spin_token(schedule):
    if schedule is None:
        return 0
    if len(schedule) != 3:
        raise ValueError('Expected two periods and a switch time')
    token = 0
    for i, value in enumerate(schedule):
        units = round(value * 10)
        if not 1 <= units <= 255 or abs(units - value * 10) > 1e-6:
            raise ValueError('Spin times must be positive tenths through 25.5 seconds')
        token |= units << (8 * (i + 1))
    return token


class Study(Colony):
    def setup(self,path='crossings',before=NORMAL,after=None,change=80,*,spin=None):
        self.spin = spin_token(spin)
        self.path = path
        self.before,self.after,self.change = before,after,change
        self.settings = []

    def exchange(self,action,reset=False,seed=0):
        if reset:
            self.index = 0
            self.history = deque([(np.zeros(4,dtype=np.float32),0.) for _ in range(5)],maxlen=5)
        if self.panel==panel(stage=2):
            return super().exchange(action,reset,seed)
        cfg = self.after if self.after and self.index>=self.change else self.before
        fields = list(PANEL.unpack(self.panel))
        fields[-3:] = tokens(self.path,cfg)
        fields[-3] |= getattr(self, 'spin', 0)
        self.panel = PANEL.pack(*fields)
        if not reset:
            self.history.append((np.array(action,copy=True),self.sway))
            action,self.sway = self.history[-1-cfg[-1]]
            action = action.copy()
            action[2:] = np.clip(action[2:]*cfg[-2],-1.,1.)
            self.index += 1
        result = super().exchange(action,reset,seed)
        if reset or (self.after and self.index==self.change+1):
            self.settings.append((self.frame_ack,*fields[-3:]))
        return result


@contextmanager
def worker(out,vision,reef=False,slot=8,*,fine_spin=False):
    if slot not in (7,8,9):
        raise ValueError('The isolated propulsion harness requires school slot 7, 8 or 9')
    mem = mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}")
    if mem[:4]==b'COL1':
        mem.close()
        raise RuntimeError('School slot busy')
    flags = ['-DirectionalReefs','-EightRoutes','-MultiReef','-PropulsionStudy','-ReefPath=crossings']
    if fine_spin:
        flags.append('-FineSpin')
    if not reef:
        flags.append('-OpenWater')
    proc = start(slot,out,swim_crossing=True,vision=vision,extra_flags=flags)
    env = Study(buffer=mem,timeout=420)
    ready = False
    try:
        env.read()
        ready = True
        projection.check_worker(slot,vision,out/f'worker-{slot}.log')
        yield env
    finally:
        # The worker is already in lockstep before the first swim reset.
        if ready:
            env.panel = panel(stage=2)
            env.timeout = 4
            try:
                env.exchange([0.]*4)
            except (TimeoutError,ConnectionError):
                pass
        env.close()
        proc.wait(timeout=90)


def verify(out,expected,slot=8):
    log = (out/f'worker-{slot}.log').read_text(errors='replace')
    labels = [tuple(map(int,line.split('PROPULSION_STUDY ')[1].split()))
              for line in log.splitlines() if 'PROPULSION_STUDY ' in line]
    if labels!=list(map(tuple,expected)):
        raise ValueError('Worker did not apply the scheduled test conditions')
    return log
