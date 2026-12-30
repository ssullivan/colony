"""Calibrate signed memory from camera history. No worker truth or task parameters as features."""
import argparse
import json
from pathlib import Path
import math
import numpy as np
import torch
from .adaptation import DELAYS
from .benchmark import fingerprint
from .general_control import General, PhaseMemory
from .paint import Pace
from .policy import DT
from .pursuit import Motion, load_pursuit
from .replay import recordings
from .rotation_split import BASE, excluded, sample_periods
from .spin_trial import TURN, CLOCK, LEAD, STUDENT, VisualSteering, load_timing

SCALES = np.linspace(.88,1.14,27)


def errors(normals):
    memory = PhaseMemory()
    losses = []
    for i, normal in enumerate(normals):
        if memory.advance(normal) is None:
            continue
        x,y = memory.phase
        age = (memory.tick-memory.last)*DT
        for d in DELAYS:
            if i+d>=len(normals) or normals[i+d] is None:
                continue
            angle = math.atan2(y,x)+memory.rate*((age+d*DT)*SCALES-age)
            losses.append(np.abs(np.cos(angle)+normals[i+d][0]))
    return np.mean(losses,axis=0) if losses else None


def synthetic(n,seed):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    for p,q in sample_periods(n*2).view(-1,2).tolist():
        t = np.arange(240)*DT
        at = rng.uniform(2,8) if rng.random()<.25 else 12.
        phase = rng.uniform(0,math.tau)+math.tau*(np.minimum(t,at)/p+np.maximum(0,t-at)/q)
        axis = np.array([np.cos(phase[0]),np.sin(phase[0])])
        xy = np.sin(phase[:,None])*axis + rng.normal(0,.012,(len(t),2))
        xy += rng.normal(0,.025,2)
        visible = (np.cos(phase)>.85)&(rng.random(len(t))>.09)
        start = rng.uniform(2,9)
        visible &= (t<start)|(t>start+rng.uniform(0,3))
        yield [np.r_[-np.sqrt(max(0,1-v@v)),v] if ok else None for v,ok in zip(xy,visible)]


@torch.inference_mode()
def extract(e,visual,clock,lead):
    if (e['task']['split']!='train' or e['family']%3 or e['timing_sha256']!=clock.sha256
            or any(round(p*10) in excluded() for p in e['task']['spin'][:2])):
        raise ValueError('Training families only. Reserved rotation detected or incompatible parent.')
    pace = Pace(clock,visual.sight,track=True)
    pace.correction = General(clock,'rotation',BASE)
    motion = Motion(lead)
    frames = np.load(e['source'],mmap_mode='c')
    normals = []
    for i,row in enumerate(e['timing']):
        rotation = motion.observe(e['sensors'][i].numpy())
        sight = pace.observe(frames[i],e['x'][i,79:81],float(row[4]),rotation=rotation)
        motion.step(sight,pace)
        torch.testing.assert_close(pace.window[0],row[:3],atol=0,rtol=0)
        normals.append(pace.normal)
    return normals


def train(out,roots,seed=511):
    torch.set_num_threads(1)
    visual = VisualSteering(TURN,STUDENT)
    clock = load_timing(CLOCK,visual)
    lead = load_pursuit(LEAD,visual)
    sim = [v for rows in synthetic(96,seed) if (v:=errors(rows)) is not None]
    real = {}
    for root in roots:
        for e in recordings(root):
            if e['arm']!='frozen':
                continue
            if e['family'] in real:
                raise ValueError('Duplicate family')
            err = errors(extract(e,visual,clock,lead))
            if err is not None:
                real[e['family']] = err
    if len(real)<4:
        raise ValueError('Need four families with delayed observations')
    valid = sorted(real)[::5]
    training = sorted(set(real)-set(valid))
    score = .25*np.mean(sim,axis=0)+.75*np.mean([real[k] for k in training],axis=0)
    held = np.mean([real[k] for k in valid],axis=0)
    best = score.argmin()
    data = json.loads(BASE.read_text())
    data['retained'] = dict(scale=float(SCALES[best]),training=training,validation=valid,
                            parent=fingerprint(BASE),seed=seed,synthetic=len(sim),
                            original_mae=float(held[np.argmin(abs(SCALES-1))]),calibrated_mae=float(held[best]))
    with out.open('x') as f:
        json.dump(data,f)
    print(data['retained'])


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    train(**vars(p.parse_args()))
