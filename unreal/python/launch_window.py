"""Predict the first painted contact from the last observation before thrust."""
import copy
import time
from types import SimpleNamespace

import numpy as np

from window_rollout import rollout
from contact_feedback import infer, aim_delta
from contact_study import DT, NOSE, unit, extrapolate
from window_model import rank
from sector_tracker import guidance
from steering_decision import DecisionAim


def direction(x,ring):
    return unit(np.array([0.,*x[1:]]) if ring else np.asarray(x))


def gap(x,y,ring):
    return float(np.arccos(np.clip(direction(x,ring)@direction(y,ring),-1.,1.)))


def geometry(x,r,ring):
    # Never turn a point in the hole into a confident sector prediction.
    radial = float(np.linalg.norm(x[1:])/r)
    tube = float(np.hypot(x[0]/r,radial-.78))
    residual = abs(tube-.22) if ring else abs(np.linalg.norm(x)/r-1.)
    valid = residual<=.15 and (not ring or .56<=radial<=1.)
    return dict(radial=radial,surface_error_m=float(residual*r),valid=bool(valid),
                azimuth=float(np.arctan2(x[2],x[1])) if ring else None,
                tube_angle=float(np.arctan2(x[0]/r,radial-.78)) if ring else None)


class WindowAim(DecisionAim):
    def __init__(self,limit,timing,model,arm,weights):
        super().__init__(limit,timing,model,None,dict(decision=False,sector=True))
        self.arm = arm
        self.weights = weights
        self.deferred = False
        self.revisions = 0
        self.previous_window = None

    def prepare_window(self,c,odom,passage):
        """Run this tick's surface decision alongside independent center planning.

        Only the surface controller mutates here. The pilot, its observer,
        and camera state are read-only until the command is assembled.
        """
        if (self.arm!='Y' or self.committed or self.deferred or self.anchor is None
                or len(self.centers)<4 or (odom.tick<self.next_check and
                (self.launch is None or odom.tick<self.launch))):
            return None
        e = passage.pilot.envelope
        if not getattr(e,'fast_launch',False):
            return None
        relative = self.anchor-odom.x
        if relative@odom.R[:,0]<-.05 or np.linalg.norm(relative)>3.4+(e.measures['stop_m'] or 0.):
            return None
        import control_fast
        from launch_physics import bank
        bank(e)  # Create one immutable motor snapshot before either consumer runs.
        scratch = SimpleNamespace(meta={},radius=c.radius)
        lane = SimpleNamespace(pilot=passage.pilot)
        job = control_fast.submit(odom.tick,self.guide,scratch,odom,lane)

        def finish():
            control_fast.join(odom.tick,job)
            # Surface command has always been applied after center guidance.
            c.meta.pop('launch',None)
            c.meta.pop('deadline',None)
            c.meta.update(scratch.meta)
            c.goal,c.cost = scratch.goal,scratch.cost
            passage.crossing = lane.crossing
        return finish

    def preview(self,c,odom,passage):
        # Issue on a detached controller and scratch command. The real pilot,
        # axis history, filter, previous gaze and meeting point stay untouched.
        probe = copy.copy(self)
        temp = SimpleNamespace(meta={},radius=c.radius)
        probe.issue(temp,odom,SimpleNamespace(pilot=passage.pilot),0,'launch',
                    self.intent,self.launch,self.meet)
        e = passage.pilot.envelope
        t = self.observation(temp,odom,e)
        if t is None:
            return None
        pred = infer(self.nets,t,e.commands[-1],e.pending[-1])
        state = (guidance(t,self.tracker,pred['remaining_s']) if t['ring'] else
                 dict(source='original',mark=t['mark'],omega=t['omega'],sigma=t['sigma']))
        info = geometry(pred['contact_m'],t['radius'],t['ring'])
        mark = None
        if state['mark'] is not None:
            mark = extrapolate(np.asarray(state['mark']),np.asarray(state['omega']),pred['remaining_s'])
        correction = aim_delta(dict(t,mark=state['mark'],omega=state['omega'],sigma=state['sigma']),pred)
        info.update(tick=t['tick'],forecast=pred,source=state['source'],correction=correction.tolist(),
                    gap=None if mark is None else gap(pred['contact_m'],mark,t['ring']),
                    scheduled_gap=None if self.selected is None else
                    gap(self.selected['normal'],self.selected['mark'],t['ring']))
        if self.arm in 'QZY':
            from launch_advantage import optics
            info['optics'] = optics(t)
        return info

    def before_launch(self,c,odom,passage,remaining,margin):
        start = time.perf_counter()
        preview = self.preview(c,odom,passage)
        event = dict(tick=int(odom.tick),preview=preview,chosen=0,options=[],
                     reason=c.meta.get('release_reason','observe'),margin=float(margin))
        c.meta['window'] = event
        if self.arm in 'QZY' and self.deferred:
            event['reason'] = c.meta.get('release_reason','held launch')
        elif self.arm!='E':
            self.decide(c,odom,passage,remaining,margin,event)
        event['ms'] = 1000*(time.perf_counter()-start)

    def movement(self,now,motion,ahead):
        if self.arm in 'EX' and self.ring:
            state = self.tracker.state(now,ahead)
            if state is not None:
                return (np.asarray(state['mark']),np.asarray(state['omega']),
                        state['sigma'],.04)
        return motion

    def choose(self,odom,e,relative,radius,remaining,motion,p,margin):
        now = odom.tick
        last = remaining*DT<max(.1,np.linalg.norm(relative)-radius-NOSE)/max(.3,e.limit)+1.25
        if self.deferred and self.launch is not None:
            # Preserve the assigned action for the paired intervention.
            # Safety overrides and the last possible attempt take priority.
            if not last and margin>=.09:
                return
            p['window_override'] = 'safety' if not last else 'deadline'
        self.previous_window = ((self.drive,self.launch-now) if self.launch is not None
                                and self.launch>now else None)
        estimate = self.movement(now,motion,np.linalg.norm(relative)/max(.3,e.limit))
        if estimate is not motion:
            p['early_sector'] = True
        super().choose(odom,e,relative,radius,remaining,estimate,p,margin)

    def decide(self,c,odom,passage,remaining,margin,event):
        now = odom.tick
        preview = event['preview']
        e = passage.pilot.envelope
        motion = self.movement(now,self.estimate(now),max(0.,(self.meet-now)*DT))
        if motion is None or preview is None or self.path.coeff is None:
            event['reason'] = 'no forecast'
            return
        radius = self.size or c.radius
        cache = {} if self.arm=='Y' else None
        options = rollout(self,odom,e,radius,remaining,motion,preview,self.previous_window,cache)
        event.update(options=options,ring=bool(self.ring),radius=float(radius),
                     rate=float(np.linalg.norm(motion[1])),speed=float(e.speed),
                     limit=float(e.limit),flow=float(e.side_current),delay=float(e.delay)*DT,
                     requested=self.arm,revision=self.revisions)
        if not options or 'release_reason' in c.meta:
            return
        for opt in options:
            opt['probability'] = opt['raw']
        if self.arm=='A':
            return
        if self.arm in 'WF':
            if self.deferred:
                event['reason'] = 'held launch'
                return
            mode = 2 if self.arm=='W' else 4
            safe = [i for i,x in enumerate(options) if x['drive']==mode and x['feasible']]
            if not safe:
                event['reason'] = 'infeasible'
                return
            j = max(safe,key=lambda i:options[i]['raw']-.018*options[i]['eta'])
            event['reason'] = 'matched action'
        elif self.arm=='Y':
            from resweep import compare
            j = compare(event,self.weights,cache,e)
            if cache.get('fast'):
                event['fast_launch'] = dict(schedules=e._launch.hits,curves=e._launch.reused)
        elif self.arm=='Z':
            from delay_choice import compare
            j = compare(event,self.weights,e)
        elif self.arm=='Q':
            from launch_advantage import rank as compare
            j = compare(event,self.weights)
        else:
            j = rank(event,self.weights)
        if j:
            opt = options[j]
            self.launch,self.meet = now+opt['delay'],opt['deadline']
            self.drive,self.lane = opt['drive'],opt['lane']
            self.intent = np.zeros(3)
            contact = opt.get('resweep',opt)
            self.selected = dict(tick=now,normal=direction(contact['point'],self.ring).tolist(),
                                 mark=contact['paint'],chance=contact.get('probability',contact['raw']),
                                 deadline=int(self.meet))
            self.deferred = True
            self.revisions += 1
            event['chosen'] = j
            self.next_check = min(self.next_check,self.launch)
