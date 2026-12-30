"""Predict the combined controller's own turn and first impact from causal signals."""
import json
import math
import time

import numpy as np

from contact_telemetry import LoggedAim
from surface_aim import extrapolate,unit

VERSION = 1
PARENTS = ('rotation_timing_hash','source','vision','hybrid_world','hybrid_hash','boundary',
           'boundary_world','network','surge','course','dynamics','strategic','retarget','memory',
           'timing','contact','body','rotation_ticks','glide','physical')
# Scalar inputs are unchanged by reflection. The vector inputs below reflect
# in Y and Z. Flipping both the proposed path and label preserves handedness.
SCALARS = ('ring','eta','range_x','speed','limit','delay','yaw_limit','radius','sigma',
           'center_age','phase_available','has_plan','previous_tail','heading_x','mark_x',
           'entry_x','phase_rate','time_along_x','range_time_difference')
VECTORS = ('heading','angular_step','velocity','to_center','to_goal','steer_error',
           'predicted_translation','center_velocity','aim_step','lateral_slip','goal_offset',
           'mark','mark_at_meet','mark_velocity','entry','aim_drift','previous_fin','current')
FEATURES = [*SCALARS,*(v+'_'+a for v in VECTORS for a in ('y','z'))]
SCALES = np.array([.25,.25,.20,.20,.20,.50,1.])
MIRROR = np.array([[1.,1.],[-1.,1.],[1.,-1.],[-1.,-1.]])
X_SIGNS = np.column_stack([np.ones((4,len(SCALARS))),np.tile(MIRROR,(1,len(VECTORS)))])
Y_SIGNS = np.column_stack([MIRROR,np.ones(4),MIRROR,np.ones((4,2))])
LAYERS = ((24,len(FEATURES)),(2,24),(16,26),(5,16))


def encode(t,tail,fin):
    """No seed, task string, target dimensions, impact label or world pose."""
    f = np.asarray(t['forward'])
    x = np.asarray(t['position'])
    relative = np.subtract(t['center'],x)
    future = np.asarray(t['future'])
    line = np.subtract(t['goal'],x)
    direction = unit(line)
    eta = float(t['eta'])
    ring = bool(t['ring'])
    size = float(t['radius'])
    w = np.zeros(3) if t['omega'] is None else np.asarray(t['omega'])
    mark = np.zeros(3) if t['mark'] is None else np.asarray(t['mark'])
    planned = extrapolate(mark,w,eta)
    entry = np.asarray(t['entry']) if t['entry'] is not None else (
        unit(np.array([0.,*planned[1:]])) if ring else -unit(relative))
    # Reference point used for the residual, in meters from the target center.
    anchor = entry*size
    if ring:
        anchor = np.array([-.22*size,*unit(entry[1:])*(.78*size)])
    velocity = np.asarray(t['velocity'])
    straight = max(0.,(relative[0]-size*(.22 if ring else 1.)-.14)/max(.35,t['limit']))
    scalars = [float(ring),eta/2,relative[0]/3,t['speed'],t['limit']-1.,t['delay']*10,
               t['turn']-1.,(size-.42)*10,t['sigma'] if t['sigma'] is not None else 1.,
               t['center_age'],float(t['mark'] is not None),float(t['entry'] is not None),
               tail,f[0],mark[0],entry[0],np.linalg.norm(w),straight/2,eta-straight]
    vectors = [f[1:]*2,np.asarray(t['axis_step'])[1:]*20,velocity[1:]*2,
               relative[1:],line[1:],(direction-f)[1:]*3,(future-t['center'])[1:],
               np.array(t['future_step'])[1:]*5,np.asarray(t['aim_step'])[1:]*10,
               (velocity-t['speed']*f)[1:]*5,(t['goal']-future)[1:]*3,
               mark[1:],planned[1:],np.cross(w,planned)[1:],entry[1:],
               (velocity-t['speed']*direction)[1:]*min(eta,2.),[fin,0.],[t['flow']*10.,0.]]
    features = np.concatenate((scalars,np.asarray(vectors).ravel())).clip(-3.,3.)
    return features,anchor


def prepare(model):
    """Validate the portable weights before the worker starts."""
    if (model.get('version')!=VERSION or model.get('features')!=FEATURES
            or len(model.get('networks',[]))!=3):
        raise ValueError('Incompatible steering model or feature schema')
    nets = []
    for net in model['networks']:
        params = [np.asarray(v,dtype=np.float64) for v in net]
        shapes = [s for rows,cols in LAYERS for s in ((rows,cols),(rows,))]
        if [v.shape for v in params]!=shapes or not all(np.isfinite(v).all() for v in params):
            raise ValueError('Invalid steering model weights')
        nets.append(params)
    return nets


def load_model(path,spec):
    model = json.loads(path.read_text())
    prepare(model)
    if model['parents']!={k:spec[k] for k in PARENTS}:
        raise ValueError('Steering model requires the same controller, vision, weights and time limit')
    if not model.get('training_seeds') or not model.get('training_blocks'):
        raise ValueError('Missing steering training provenance')
    return model


def forward(params,x):
    a,b,c,d,e,f,g,h = params
    state = np.tanh(x@a.T+b)
    turn = state@c.T+d
    # Contact, time and reachability explicitly condition on the predicted
    # heading change. The observed future heading never enters this head.
    y = np.tanh(np.concatenate((state,turn),axis=-1)@e.T+f)@g.T+h
    return np.concatenate((turn,y),axis=-1)


def infer(nets,t,tail,fin):
    features,anchor = encode(t,tail,fin)
    x = features*X_SIGNS
    out = np.asarray([(forward(net,x)*Y_SIGNS).mean(axis=0) for net in nets])*SCALES
    y = out.mean(axis=0)
    pos = anchor+y[2:5]
    spread = float(np.linalg.norm(out[:,2:5].std(axis=0)))
    eta = max(.017,float(t['eta'])+float(np.clip(y[5],-.65,.65)))
    return dict(turn_yz=y[:2].tolist(),contact_m=pos.tolist(),prior_m=anchor.tolist(),
                remaining_s=eta,reach=float(1./(1.+math.exp(-np.clip(y[6],-20.,20.)))),
                spread_m=spread)


def aim_delta(t,pred):
    """Bounded terminal aim feedback. A learned estimate cannot override safety."""
    zero = np.zeros(3)
    if t['mark'] is None or t['entry'] is None or t['sigma']>.5:
        return zero
    size = t['radius']
    radius = (.78 if t['ring'] else 1.)*size
    mark = extrapolate(np.asarray(t['mark']),np.asarray(t['omega']),pred['remaining_s'])
    loc = np.asarray(pred['contact_m'])
    if t['ring']:
        mark = unit(np.array([0.,*mark[1:]]))
        normal = unit(np.array([0.,*loc[1:]]))
        # Move tangentially along the tube. Do not direct the fish through
        # the hole if the sector suddenly appears on the opposite side.
        delta = mark-normal*(mark@normal)
    else:
        facing = unit(np.subtract(t['position'],t['future']))
        if facing@mark<.20:
            return zero
        difference = mark-unit(loc)
        delta = difference-facing*(facing@difference)
    delta[0] = 0.
    confidence = pred['reach']*max(0.,1.-pred['spread_m']/.20)
    authority = np.clip((pred['remaining_s']-.08)/.38,0.,1.)
    move = delta*radius*.6*confidence*authority
    return move*min(1.,.12/max(1.e-9,np.linalg.norm(move)))


class FeedbackAim(LoggedAim):
    def __init__(self,limit,timing,model):
        super().__init__(limit,timing)
        self.nets = prepare(model)
        self.adjust = np.zeros(3)

    def feedback(self,c,odom,passage,trace):
        started = time.perf_counter()
        envelope = passage.pilot.envelope
        pred = infer(self.nets,trace,envelope.commands[-1],envelope.pending[-1])
        self.apply_feedback(c,odom,passage,trace,pred,started)

    def apply_feedback(self,c,odom,passage,trace,pred,started):
        change = aim_delta(trace,pred)
        self.adjust = (.55*self.adjust+.45*change if np.any(change) else np.zeros(3))
        goal = np.asarray(trace['goal'])+self.adjust
        c.goal = goal
        # The scheduler still owns speed, braking and launch time. Retain
        # the full body and collision cost when ranking individual commands.
        prior = passage.crossing
        passage.crossing = (prior[0],(goal-odom.x)@odom.R,*prior[2:])
        pred.update(adjust_m=self.adjust.tolist(),ms=1000*(time.perf_counter()-started))
        c.meta.update(feedback=pred,meeting_point=goal.tolist(),goal=goal.tolist())
