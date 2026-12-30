"""Causal, one-time choice of whether to allow the bounded learned steering."""
import time
import numpy as np

from contact_feedback import FeedbackAim,aim_delta,infer
from rotation_memory import HALF
from sector_tracker import candidates,guidance,SectorTracker
from surface_aim import extrapolate,unit

FEATURES = ['ring','prior_margin','learned_margin','contact_disagreement','mark_age',
            'sigma','aim_change','eta','delay','heading_change','spread','arrival_shift']


def launch_inputs(t,p,age):
    if any(t[k] is None for k in ('entry','mark','omega','sigma')) or age is None:
        return None
    def direction(v):
        return unit(np.array([0.,*v[1:]]) if t['ring'] else np.asarray(v))
    def gap(a,b):
        return np.arccos(np.clip(direction(a)@direction(b),-1.,1.))
    n,w = np.asarray(t['mark']),np.asarray(t['omega'])
    planned = extrapolate(n,w,t['eta'])
    predicted = extrapolate(n,w,p['remaining_s'])
    inputs = np.array([float(t['ring']),HALF-gap(t['entry'],planned),
                       HALF-gap(p['contact_m'],predicted),gap(t['entry'],p['contact_m']),
                       age,t['sigma'],np.linalg.norm(aim_delta(t,p)),t['eta'],t['delay'],
                       np.linalg.norm(p['turn_yz']),p['spread_m'],p['remaining_s']-t['eta']])
    return inputs.tolist() if np.isfinite(inputs).all() else None


def select(rule,x):
    if x is None:
        return dict(allow=False,reason='missing evidence',benefit=None)
    if rule['kind']=='margin':
        # Let C finish a predicted hit with one uncertainty radius to spare.
        safe = x[1]>x[5]
        return dict(allow=not safe,reason='inside paint' if safe else 'low margin',benefit=None)
    if rule['kind']!='ridge' or rule['features']!=FEATURES:
        raise ValueError('Unsupported launch decision model')
    z = ((np.asarray(x)-rule['mean'])/rule['scale']).clip(-3.,3.)
    benefit = float(np.clip(z@rule['weights']+rule['intercept'],-1.,1.))
    return dict(allow=benefit>rule['threshold'],benefit=benefit,reason='predicted gain')


class DecisionAim(FeedbackAim):
    def __init__(self,limit,timing,model,rule,arm):
        super().__init__(limit,timing,model)
        self.rule = rule if arm['decision'] else None
        self.tracker = SectorTracker() if arm['sector'] else None
        self.choice = None

    def observe(self,c,odom,eyes):
        old = self.ring
        super().observe(c,odom,eyes)
        if self.tracker is None:
            return
        if old!=self.ring:
            self.tracker = SectorTracker()
        if self.ring and odom.tick%2==0:
            start = time.perf_counter()
            boxes = c.meta.get('recovered_rim',c.meta.get('boundary'))
            peaks = candidates(eyes,boxes,odom)
            self.tracker.add(odom.tick,peaks)
            c.meta['sector_ms'] = 1000*(time.perf_counter()-start)

    def feedback(self,c,odom,passage,trace):
        started = time.perf_counter()
        envelope = passage.pilot.envelope
        if self.choice is not None and not self.choice['allow']:
            c.meta['decision'] = self.choice
            return
        pred = infer(self.nets,trace,envelope.commands[-1],envelope.pending[-1])
        if self.choice is None:
            # Always query the original trajectory and mark at launch, even
            # when a different paint estimate will later guide the correction.
            x = launch_inputs(trace,pred,c.meta.get('patch_age_s'))
            choice = (select(self.rule,x) if self.rule is not None else
                      dict(allow=True,reason='always enabled',benefit=None))
            self.choice = dict(choice,tick=trace['tick'],inputs=x)
        c.meta['decision'] = self.choice
        if not self.choice['allow']:
            return
        if self.tracker is not None and trace['ring']:
            state = guidance(trace,self.tracker,pred['remaining_s'])
            c.meta['sector_guidance'] = state
            trace = dict(trace,mark=state['mark'],omega=state['omega'],sigma=state['sigma'])
        self.apply_feedback(c,odom,passage,trace,pred,started)
