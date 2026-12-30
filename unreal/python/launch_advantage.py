"""Relative first-touch values at a proposed launch, from sensor estimates only."""
import numpy as np
from strategic import DT
from window_model import finalists

FEATURES = ['ring','speed_fraction','stopping_margin','center_age','vertical_motion',
            'vertical_speed','target_speed','depth_change','lateral_change','course_change',
            'phase_rate','preview_gap','surface_error','predicted_reach','predicted_spread',
            'steering_correction','wait','glide','delay','launch_speed','launch_turn',
            'vertical_turn','powered_time','support','sweep_score','sweep_gap','phase_uncertainty',
            'point_shift','paint_shift','paint_motion_alignment','travel_during_delay',
            'pitch_change','timing_shift','change_in_score','change_in_turn']
HIDDEN = 12
MEMBERS = 5


def optics(t):
    """The launch trace is built before modifying the schedule or issuing thrust."""
    return dict(step=(np.asarray(t['future_step'])[1:]/.2).tolist(),
                shift=np.subtract(t['future'],t['center'])[1:].tolist(),
                bearing=t['forward'][1:],age=t['center_age'])


def features(event,o):
    p = event['preview']
    f = p['forecast']
    t = p['optics']
    v = np.asarray(t['step'])
    shift = np.asarray(t['shift'])
    vertical = (abs(shift[1])+abs(v[1]))/max(.05,np.abs(v).sum()+np.abs(shift).sum())
    start = event['options'][0]
    size = event['radius']
    delay = o['delay']*DT
    def change(field):
        if o[field] is None or start[field] is None:
            return 0.
        return np.linalg.norm(np.subtract(o[field],start[field]))
    def missing(x,default):
        return default if x is None else x
    return [int(event['ring']),event['speed']/max(.1,event['limit']),event['margin'],t['age'],
            vertical,abs(v[1]),np.linalg.norm(v),abs(shift[1]),abs(shift[0]),
            np.linalg.norm(f['turn_yz']),event['rate'],missing(p['gap'],.8) if p['valid'] else .8,
            p['surface_error_m']/size,f['reach'],f['spread_m'],np.linalg.norm(p['correction']),
            int(o['drive']==2),int(o['drive']==4),delay,o['speed'],o['turn'],
            abs(o['heading'][2]-t['bearing'][1]),missing(o['eta'],0.)-delay,o['support'],o['raw'],
            min(1.5,missing(o['gap'],1.5)),o['sigma'],change('point')/size,change('paint'),
            v@o['paint'][1:] if o['paint'] is not None else 0.,delay*np.linalg.norm(v),
            abs(o['heading'][2]-start['heading'][2]),missing(o['eta'],0.)-missing(start['eta'],0.),
            o['raw']-start['raw'],o['turn']-start['turn']]


def validate(m,extra=(),kind=None):
    names = FEATURES+list(extra)
    expected = kind or ('motor-choice-v1' if extra else 'paired-launch-v1')
    if (m.get('kind')!=expected or m['features']!=names or
            len(m['nets'])!=MEMBERS or len(m['mean'])!=len(names) or
            len(m['scale'])!=len(names) or min(m['scale'])<=0 or
            not np.isfinite([m['mean'],m['scale']]).all()):
        raise ValueError('Invalid advantage model')
    for net in m['nets']:
        if len(net)!=3 or any(np.shape(v)!=shape or not np.isfinite(v).all()
               for v,shape in zip(net,[(HIDDEN,len(names)),(HIDDEN,),(3,HIDDEN)])):
            raise ValueError('Invalid advantage network shape or weights')


def advantages(model,inputs):
    """A common action value offset cancels in every pair. Launch is exactly zero."""
    z = ((np.asarray(inputs)-model['mean'])/model['scale']).clip(-3.,3.)
    y = np.stack([np.tanh(z@np.asarray(w).T+b)@np.asarray(head).T
                  for w,b,head in model['nets']])
    return y-y[:,:1]


def rank(event,model,encode=features,allowed=None):
    options = event['options']
    ids = finalists(options)
    event['reason'] = 'keep scheduled launch'
    if event['revision']:
        event['reason'] = 'held launch'
        return 0
    diffs = advantages(model,[encode(event,options[i]) for i in ids])
    best,gain = 0,0.
    for j,i in enumerate(ids):
        o = options[i]
        d = diffs[:,j,0]
        o.update(finalist=True,relative=float(d.mean()),votes=int((d>0).sum()),
                 relative_std=float(d.std()))
        if not i:
            continue
        if o['delay']>model['max_delay'][str(o['drive'])] or o['eta']<=o['delay']*DT:
            o['rejected'] = 'outside supported delay'
        elif allowed is not None and not allowed(o):
            o['rejected'] = 'unsafe or missed corrected contact'
        elif o['votes']<4:
            o['rejected'] = 'insufficient agreement'
        elif o['relative']>gain:
            best,gain = i,o['relative']
    if best:
        event['reason'] = 'predicted first-touch gain'
    return best
