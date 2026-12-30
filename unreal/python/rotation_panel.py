"""Reproducible schedules for the isolated rotating-mark worker."""
import math
import random
import numpy as np

from actuation_study import NORMAL
from spiky import CODE as SPIKY, SOLIDS


OBLIQUE = 'spinTilt'
MOVING = ('spinH','spinV','spinRingH','spinRingV')
VARIED = ('varSpinH','varSpinV','varSpinRingH','varSpinRingV')
BLOCK_MASK = (1<<22)-1
# L = pilot, C = frozen combined, N = combined with learned feedback.
# Balance all six permutations, reversing C/N order for each shape.
STEERING_ORDER = ('CNL','NCL','CLN','NLC','LNC','LCN','NCL','CNL',
                  'CLN','NLC','LCN','LNC','LNC','LCN','NLC','CLN')
# Mild changes to water, thrust, steering gain and command delay.
WATERS = (NORMAL,(90,105,-2,2,1,1.12,1),(115,95,1,-3,1,.88,1),(105,100,2,1,-3,1.,0))


def tilt(seed):
    return (15+(seed>>6)%61)*(-1 if seed&1 else 1)


def panel(kind,first,repeats,excluded):
    """Hold phase and water fixed across the four oscillating cases per block."""
    rng = random.Random(first)
    used = set(excluded)
    for rep in range(repeats):
        if kind=='steering':
            # A whole block shares all low motion bits and tilt. Alternate the
            # original benchmark with varied periods, amplitudes and water.
            while True:
                base = rng.randrange(100000,1000000000)
                base = (base&~2) | (((rep//2+rep)%2)<<1)
                block = [base+i*(61<<22) for i in range(4)]
                if (not used.intersection(block) and
                        not {k&BLOCK_MASK for k in used}.intersection({base&BLOCK_MASK})):
                    break
            varied = rep%2==1
            water = WATERS[1+((rep//2+first)%3)] if varied else NORMAL
            for i,(name,seed) in enumerate(zip(MOVING,block)):
                used.add(seed)
                yield seed,name,193 if i>=2 else 0,VARIED[i] if varied else name,water,None
        elif kind=='oscillating':
            while True:
                # Multiple of 61 keeps the oblique tilt identical and high
                # bits preserve both phases and the center's initial offset.
                base = rng.randrange(100000,1000000000)
                block = [base+i*(61<<22) for i in range(4)]
                if not used.intersection(block):
                    break
            for mode,seed in zip(MOVING,block):
                used.add(seed)
                yield seed,mode,193 if 'Ring' in mode else 0,mode,NORMAL,None
        elif kind=='oblique':
            # Stratify tilt magnitude. Independently balance direction and period.
            for i in range(4):
                while True:
                    seed = rng.randrange(100000,2000000000)&~7
                    seed |= ((i+rep)&1) | (((i//2+rep)&1)<<1) | (((i+i//2+rep)&1)<<2)
                    if seed not in used and min(3,(abs(tilt(seed))-15)//15)==i:
                        break
                used.add(seed)
                yield seed,OBLIQUE,0,OBLIQUE,NORMAL,None
        else:
            raise ValueError('Unknown rotating panel')


def check_motion(seed,mode,shape,positions,normals,spin=None):
    """Verify the motion recorded by Unreal. Never import this in the policy."""
    diagonal = mode == 'varSpinD'
    varied = mode in VARIED or diagonal
    if varied and not diagonal:
        mode = MOVING[VARIED.index(mode)]
    ring = mode in MOVING[2:]
    if mode not in (OBLIQUE,*MOVING,'varSpinD') or shape not in ((193,) if ring else (0, SPIKY,*SOLIDS)):
        raise ValueError('Wrong painted object')
    # Reset advances one physics step before the first exposure.
    times = (np.arange(len(positions))+1)*.05
    expected = np.tile([700.,-80. if seed&8 else 80.,395. if seed&16 else 505.],(len(times),1))
    amplitude = 45.+10.*((seed>>8)&3) if varied else 65.
    cycle = 5.2+.8*((seed>>14)&3) if varied else 6.4
    if diagonal:
        move = amplitude*np.sin(2*np.pi*(times/cycle+((seed>>10)&15)/16.))/np.sqrt(2)
        expected[:,1] += move
        expected[:,2] += -move if seed&4 else move
    elif mode in MOVING:
        component = 1 if mode.endswith('H') else 2
        expected[:,component] += amplitude*np.sin(2*np.pi*(times/cycle+((seed>>10)&15)/16.))
    period = 3. if mode==OBLIQUE and seed&4 else 6.
    if varied:
        period = 4.8+.8*(((seed>>2)&1)+2*((seed>>5)&1))
    turns = times/period
    if spin is not None:
        before, after, at = spin
        turns = np.minimum(times, at)/before + np.maximum(times-at, 0)/after
    phase = 2*np.pi*(((seed>>16)%32)/32.+(-1 if seed&2 else 1)*turns)
    a = math.radians(tilt(seed))
    if ring:
        marks = np.stack((np.zeros_like(times),np.cos(phase),np.sin(phase)),axis=1)
    else:
        marks = np.stack((-np.cos(phase),-math.cos(a)*np.sin(phase),math.sin(a)*np.sin(phase)),axis=1)
    np.testing.assert_allclose(positions,expected,atol=.025,rtol=0.)
    np.testing.assert_allclose(normals,marks,atol=.00035,rtol=0.)
    return dict(axis_tilt_deg=None if ring else tilt(seed),period_s=period,
                spin_sign=-1 if seed&2 else 1,
                displacement_cm=amplitude if mode in MOVING or diagonal else 0.,
                translation_period_s=cycle if mode in MOVING or diagonal else None)
