"""One bounded correction on the first predicted approach to a painted solid."""
from collections import deque
import math

import torch

from .benchmark import fingerprint
from .contact_clock import restore
from .policy import DT
from .rotation_prior import extrapolate


def correction(mark,axis,rate,eta,*,full_phase=False):
    # Positive phase means the mark has passed the nearest point by the
    # estimated contact time. Allow some travel in the direction of spin.
    phase = math.atan2(float(mark[1:]@axis),-float(mark[0]))
    shift = max(-.065,min(.065,(phase-.08)/rate))
    # Spread the arrival change over the first half of the approach.
    # Keep a steering correction for the residual lateral displacement.
    dv = max(-.22,min(.22,2.4*shift/eta))
    direction = axis.flip(0)
    # Near full thrust, the requested arrival advance may never happen.
    # Aim along the original forecast in the steering experiment.
    turn = .45*math.sin(phase if full_phase else phase-rate*shift)*direction
    return torch.cat((turn.clamp(-.12,.12),mark.new_tensor([dv])))


class Approach:
    def __init__(self,path,parent,guided,*,full_phase=False,response=None,limited=False,risk=None):
        self.predict = restore(path,parent)
        self.sha256 = fingerprint(path)
        self.guided = guided
        self.full_phase = full_phase
        self.response = None
        self.pending = None
        self.limited = limited
        self.risk = None
        if response is not None:
            from .motor_response import restore as load_response
            self.response = load_response(response)
            self.response_sha256 = fingerprint(response)
        if risk is not None:
            from .contact_risk import restore as load_risk
            self.risk = load_risk(risk,self.response_sha256)
            self.risk_sha256 = fingerprint(risk)
        self.history = deque(maxlen=80)
        self.event = None
        self.delta = None

    def observe(self,tick,x,log_time,pace):
        if self.event is not None:
            return
        self.history.append(x)
        estimate = log_time.expm1().clamp(0.,10.)
        if estimate>self.predict.horizon:
            return
        history = torch.stack(list(self.history))
        eta = self.predict(history,estimate)
        marks,valid = extrapolate(history,eta)
        mark = marks[-1]
        self.event = dict(tick=tick,estimate=float(estimate),eta=float(eta),
                          ready=bool(valid[-1]),mark=mark.tolist())
        memory = getattr(pace.correction,'memory',None)
        if (not valid[-1] or not pace.faceted or memory is None or memory.axis is None
                or x[55]<.2 or not .35<=eta<=self.predict.horizon+.35 or mark[0]>-.5):
            return
        if self.response is not None:
            if len(history)>=4 and eta>=.7 and pace.initial_shape==2 and x[55]>5.4:
                axis = x.new_tensor(memory.axis)
                phase = math.atan2(float(mark[1:]@axis),-float(mark[0]))
                self.pending = history,axis,float(eta),phase,float(x[55])
            return
        self.delta = correction(mark,x.new_tensor(memory.axis),float(x[55]),float(eta),
                                full_phase=self.full_phase)
        self.event['delta'] = self.delta.tolist()

    def apply(self,tick,base):
        if self.pending is not None:
            from .motor_response import choose
            history,*args = self.pending
            self.pending = None
            self.delta,change = choose(self.response,history,base,*args,limited=self.limited)
            if self.risk is not None:
                from .contact_risk import select
                axis,eta,phase,rate = args
                turn = correction(history.new_tensor(self.event['mark']),axis,rate,eta,full_phase=True)
                self.delta,change = select(self.risk,self.response,history,base,self.event,turn,self.delta)
            self.event.update(delta=self.delta.tolist(),response=change.tolist())
        if self.delta is None:
            return base
        age = (tick-self.event['tick'])*DT
        weight = min(1.,max(0.,2.-3.*age/self.event['eta']))
        return base+self.delta*weight
