"""Action-conditioned first physical touch model. No simulator imports."""
import numpy as np
from strategic import DT

FEATURES = ['ring','wait','glide','delay_s','initial_speed','launch_speed','turn',
            'forward_y','forward_z','flow','lag','turn_forecast','correction','valid',
            'reach','contact_spread','learned_gap','sweep_gap','support','chance',
            'sigma','remaining','phase_rate','disagreement','ring_wait','ring_glide',
            'ring_gap','wait_speed','glide_speed','wait_turn','glide_turn']


def features(event,o):
    p = event['preview']
    f = p['forecast']
    ring = int(event['ring'])
    wait,glide = int(o['drive']==2),int(o['drive']==4)
    radius = event['radius']
    gap = min(1.5,o['gap'] if o['gap'] is not None else 1.5)
    difference = (np.linalg.norm(np.subtract(o['point'],f['contact_m']))/radius
                  if o['point'] is not None else 2.)
    return [ring,wait,glide,o['delay']*DT,event['speed'],o['speed'],o['turn'],
            *o['heading'][1:],event['flow'],event['delay'],np.linalg.norm(f['turn_yz']),
            np.linalg.norm(p['correction']),int(p['valid']),f['reach'],f['spread_m'],
            p['gap'] if p['valid'] and p['gap'] is not None else .8,gap,
            o['support'],o['raw'],o['sigma'],o['eta'] or 0.,event['rate'],difference,
            ring*wait,ring*glide,ring*gap,wait*event['speed'],glide*event['speed'],
            wait*o['turn'],glide*o['turn']]


def finalists(options):
    """Compare actions with training support, one winner per drive type."""
    if not options:
        return []
    ids = [0]
    for mode in (2,4):
        safe = [j for j,x in enumerate(options) if x['drive']==mode and x['feasible']]
        if safe:
            ids.append(max(safe,key=lambda j:options[j]['raw']-.018*options[j]['eta']))
    return ids


def predict(model,event,options):
    if model['version']!=1 or model['features']!=FEATURES:
        raise ValueError('Incompatible first-touch model')
    x = np.array([features(event,o) for o in options])
    z = ((x-model['mean'])/model['scale']).clip(-2.5,2.5)
    y = z@model['weights']+model['bias']
    results = []
    for o,v in zip(options,y):
        # Conditional means are diagnostic. Keep the swept point and mark
        # together when ranking, never turn the average into a collision.
        eta,point = o['eta'],o['point']
        if point is not None:
            if model['use_time']:
                eta = float(max(DT,eta+np.clip(v[1],-.45,.45)))
            if model['use_point']:
                point = (np.asarray(point)+np.clip(v[2:],-.14,.14)).tolist()
        prob = float(np.clip(o['raw']+v[0],.01,.99)) if model['use_prob'] else o['raw']
        results.append(dict(probability=prob,expected_time=eta,expected_point=point))
    return results


def rank(event,model):
    opts = event['options']
    ids = finalists(opts)
    chosen = [opts[i] for i in ids]
    for o,p in zip(chosen,predict(model,event,chosen)):
        o.update(p,finalist=True)
    initial = opts[0]
    event['reason'] = 'retain launch'
    if event['revision']>=1:
        event['reason'] = 'held launch'
        return 0
    best,gain = 0,0.
    for j in ids[1:]:
        o = opts[j]
        # Training did not explore arbitrarily late launches. No second
        # deferral, even if the target looks favorable another period out.
        if o['delay']>model['max_delay'][str(o['drive'])] or o['expected_time']<=o['delay']*DT:
            o['rejected'] = 'unsupported delay or early touch'
            continue
        bonus = o['probability']-initial['probability']
        cost = (.018*max(0.,o['expected_time']-(initial['expected_time'] or 0.))+.008*(o['drive']==2)+
                .12*(o['uncertainty']+initial['uncertainty'])+.035)
        o['advantage'] = bonus-cost
        if o['advantage']>gain:
            best,gain = j,o['advantage']
    if best:
        event['reason'] = 'higher painted first-touch probability'
    return best
