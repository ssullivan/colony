"""Second hull sweep for matched delayed actions. Inputs end at the proposed launch."""
import numpy as np

from delay_choice import EXTRA,inputs,validate_motor
from delay_motion import distance,forecast
from launch_advantage import FEATURES,features,rank,validate
from window_model import finalists
from window_rollout import DT,assess,angles,norm

DELTA = ['impact_seconds_change','contact_change_radii','sector_motion','gap_change',
         'probability_change','support_change','early_or_missed','vertical_contact_change']


def displacement(event,option,n):
    """Add only the learned change to the already timing-calibrated trajectory.
    After the trained recovery interval, decay velocity error under drag.
    Retain the position offset, even when both speeds reach their limit."""
    raw = event['motor_state'][str(option['drive'])]
    delta = np.subtract(option['response']['speed'],raw['curve'])
    if n>len(delta):
        rate = (.55+1.4*abs(event['limit']-raw['current']))*raw['drag']/.9
        tail = delta[-1]*np.exp(-rate*DT*np.arange(1,n-len(delta)+1))
        delta = np.r_[delta,tail]
    return distance(0.,delta[:n])


def resweep(event,options,cache):
    """Keep the actual pilot's lane, aim deadline and release action fixed.
    Recompute the first intersection for all five perturbations per action."""
    if not options:
        return
    ids = np.array([i for i in finalists(event['options'])[1:]])
    lanes = [o['lane'] for o in options]
    # Advanced indexing copies just the retained lanes, never the entire bank.
    samples = cache['samples'][:,ids,lanes]
    n = samples.shape[2]-1
    ds = np.stack([displacement(event,o,n) for o in options])
    f = cache['forward']
    d = cache['direction'][ids,lanes,None,:]
    b = cache['blend'][ids,0,:,None]
    desired = d+(1-b)*(cache['center']-d)
    vector = desired+cache['persistence'][ids,lanes,:,None]*(f-desired)
    samples[:,:,1:,:3] += ds[...,None]*vector
    samples[1:3,:,1:,:3] += np.array([-1.,1.])[:,None,None,None]*.06*ds[...,None]*f
    delay = np.array([o['delay'] for o in options])
    result = assess(samples[:,:,None],cache['up'],event['radius'],event['ring'],
                    cache['motion'],event['preview'],delay,cache['lag'][ids,lanes,None],cache.get('fast',False))
    impact,points,marks,error,width,chance,prob,early,unsafe = result
    for i,o in enumerate(options):
        seconds = float(impact[0,i,0])
        valid = seconds>=0
        o['resweep'] = dict(eta=seconds if valid else None,feasible=bool(not unsafe[i,0]),
                            early=bool(early[:,i,0].any()),raw=float(prob[i,0]),
                            sigma=float(width[0,i,0]),support=float((impact[:,i,0]>=0).mean()),
                            uncertainty=float(chance[:,i,0].std()),
                            point=points[0,i,0].tolist() if valid else None,
                            paint=marks[0,i,0].tolist() if valid else None,
                            gap=float(error[0,i,0]) if valid else None)


def encode(event,motor,cache):
    opts = event['options']
    ids = finalists(opts)
    # Only the actions with paired experience are eligible. A disqualified
    # maneuver must not promote an untrained runner-up from the same drive.
    base = [inputs(event,opts[i],motor) for i in ids]
    delayed = [opts[i] for i in ids[1:]]
    resweep(event,delayed,cache)
    result = {id(opts[0]):base[0]+[0.]*len(DELTA)}
    for o,x in zip(delayed,base[1:]):
        r = o['resweep']
        valid = r['point'] is not None
        shift = np.subtract(r['point'],o['point'])/event['radius'] if valid else np.zeros(3)
        delta = [(r['eta']-o['eta']) if valid else 0.,norm(shift),
                 angles(np.asarray(r['paint']),np.asarray(o['paint']),event['ring']) if valid else 0.,
                 (r['gap'] if valid else 1.5)-o['gap'],r['raw']-o['raw'],r['support']-o['support'],
                 float(not r['feasible']),shift[2]]
        # Replace the old geometry in the inherited scorer as well as
        # supplying the change. Preserve the original speed residual inputs.
        result[id(o)] = features(event,dict(o,**r))+x[len(FEATURES):]+delta
    return result


def compare(event,model,cache,envelope=None):
    if envelope is not None:
        event['motor_state'] = forecast(envelope,event)
    values = encode(event,model['motor'],cache)
    return rank(event,model,encode=lambda e,o:values[id(o)],
                allowed=lambda o:o['resweep']['feasible'])


def verify(previous,model):
    validate_motor(previous)
    validate(model,extra=EXTRA+DELTA,kind='resweep-v1')
    for key in ('motor','motor_features','parent','blocks','max_delay'):
        if previous[key]!=model[key]:
            raise ValueError('Changed source '+key)
    n = len(previous['features'])
    if any(previous[k]!=model[k][:n] for k in ('mean','scale')):
        raise ValueError('Changed feature normalization')
    for a,b in zip(previous['nets'],model['nets']):
        if a[1:]!=b[1:] or not np.array_equal(a[0],np.asarray(b[0])[:,:n]):
            raise ValueError('Changed frozen scorer')
