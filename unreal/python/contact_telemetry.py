"""Record causal inputs to the combined moving-mark controller."""
import numpy as np
from contact_study import StudyAim,DT


class LoggedAim(StudyAim):
    def __init__(self,limit,timing):
        super().__init__('C',limit,timing)
        self.previous_axis = None
        self.previous_aim = None

    def guide(self,c,odom,passage):
        super().guide(c,odom,passage)
        p = c.meta
        trace = self.observation(c,odom,passage.pilot.envelope)
        self.previous_axis = odom.R[:,0].copy()
        self.previous_aim = np.asarray(p['meeting_point']).copy() if trace is not None else None
        if trace is None:
            return
        p['feedback_input'] = trace
        if trace['phase']=='launch':
            self.feedback(c,odom,passage,trace)

    def observation(self,c,odom,e):
        p = c.meta
        now = int(odom.tick)
        forward = odom.R[:,0].copy()
        position = np.asarray(odom.x)
        axis_change = forward-(forward if self.previous_axis is None else self.previous_axis)
        target = p.get('meeting_point')
        if target is None or self.anchor is None or self.path.coeff is None:
            return
        goal = np.asarray(target)
        change = goal-(goal if self.previous_aim is None else self.previous_aim)
        eta = max(0.,(self.meet-now)*DT) if self.meet is not None else 0.
        planned = self.path.at(now,eta)
        motion = self.estimate(now)
        return dict(tick=now,forward=forward.tolist(),axis_step=axis_change.tolist(),
                     position=position.tolist(),velocity=np.asarray(odom.v).tolist(),
                     goal=goal.tolist(),aim_step=change.tolist(),eta=eta,
                     center=self.anchor.tolist(),future=planned.tolist(),
                     future_step=(self.path.at(now,eta+.2)-planned).tolist(),
                     center_age=(now-self.path.history[-1][0])*DT,
                     radius=float(self.size or c.radius),ring=bool(self.ring),
                     speed=float(e.speed),side=float(e.side),limit=float(e.limit),
                     delay=float(e.delay)*DT,flow=float(e.side_current),turn=float(e.yaw_limit),
                     entry=self.selected['normal'] if self.selected is not None else None,
                     mark=motion[0].tolist() if motion is not None else None,
                     omega=motion[1].tolist() if motion is not None else None,
                     sigma=float(motion[2]) if motion is not None else None,
                     phase=p.get('surface_state'),lane=int(self.lane))

    def feedback(self,c,odom,passage,trace):
        # Identical to combined C until an explicit predictor is loaded.
        pass
