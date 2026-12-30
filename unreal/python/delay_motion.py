"""Closed-loop response to scheduled holds and glides, using sensor history only."""
import numpy as np

from strategic import DT
from window_model import finalists

RECOVERY = 10
F = ['delay_s','time','time_after','fraction','released','speed','tail','last_command',
     'queued','strength','drag','current','latency','confidence','free_speed',
     'speed_change','stop_fraction','margin','turn','pitch','vertical_speed',
     'lateral_speed','step','timing','distance_left']


def forecast(envelope,event):
    """Re-use the adaptive force model including the command queue. Predict
    to the end of the delay and another half-second under powered release."""
    options = event['options']
    ids = finalists(options)[1:]
    if not ids:
        return {}
    delay = np.array([options[j]['delay'] for j in ids])
    mode = np.array([options[j]['drive'] for j in ids])
    command = np.where(mode==4,np.nan,0.)
    if getattr(envelope,'fast_launch',False):
        from launch_physics import bank
        speed = bank(envelope).alternatives(mode,delay,RECOVERY)
    else:
        requests = np.where(np.arange(delay.max()+RECOVERY)<delay[:,None],command[:,None],1.6)
        speed = envelope.forecast(requests)
    history = list(envelope.commands)
    lag = envelope.delay
    state = dict(motor=float(envelope.motor),command=float(history[-1]),
                 queued=float(np.mean(history[-lag:])) if lag else 0.,
                 drag=float(envelope.scale),current=float(envelope.current),
                 strength=float(envelope.strength),confidence=float(envelope.confidence),
                 stop=float(envelope.measures.get('stop_s') or 3.))
    return {str(options[j]['drive']):dict(state,curve=speed[k][:delay[k]+RECOVERY].tolist())
            for k,j in enumerate(ids)}


def design(event,o):
    raw = event['motor_state'][str(o['drive'])]
    v = np.asarray(raw['curve'])
    d = o['delay']
    k = np.arange(1,len(v)+1)
    elapsed = k*DT
    within = np.minimum(k,d)*DT
    powered = np.maximum(k-d,0)*DT
    obs = event['preview']['optics']
    v0 = event['speed']
    return np.stack(np.broadcast_arrays(
        min(2.,d*DT),np.minimum(elapsed,2.),powered,np.minimum(1.,k/d),k>d,
        v0,raw['motor'],raw['command'],raw['queued'],raw['strength'],raw['drag'],
        raw['current'],event['delay'],raw['confidence'],v,v-v0,
        np.minimum(2.,within/max(DT,raw['stop'])),event['margin'],o['turn'],
        abs(o['heading'][2]-obs['bearing'][1]),abs(obs['step'][1]),abs(obs['step'][0]),
        min(1.,d*DT)*v0,np.minimum(1.,(d*DT-elapsed).clip(0)),
        np.minimum(2.,np.maximum(0.,o['eta']-elapsed))),axis=-1)


def distance(initial,curve):
    v = np.r_[initial,curve]
    return np.cumsum((v[:-1]+v[1:])*(.5*DT))


def corrected(event,o,model):
    """Conditional speed and along-track travel, independent of actual future commands."""
    raw = event['motor_state'][str(o['drive'])]
    v = np.asarray(raw['curve'])
    d = o['delay']
    m = model[str(o['drive'])]
    z = ((design(event,o)-m['mean'])/m['scale']).clip(-3.,3.)
    correction = z@m['w']+m['b']
    k = np.arange(1,len(v)+1)
    # The first delayed commands are already in the queue. Retain those
    # physics steps, and bound the speed correction by available thrust.
    limit = np.minimum(.75,4.5*np.maximum(0.,k*DT-event['delay']))
    update = np.clip(correction[:,0],-limit,limit)
    pred = v+m['gain']*update
    delivered = float(np.clip(correction[d-1,1],0.,1.))
    travel = distance(event['speed'],pred)
    base = distance(event['speed'],v)
    return dict(speed=pred.tolist(),travel=travel.tolist(),delivery=delivered,
                release=float(pred[d-1]),baseline=float(v[d-1]),
                delay_m=float(travel[d-1]),physics_m=float(base[d-1]),
                recovery=float(pred[-1]),physics_recovery=float(v[-1]),
                extra_m=float(travel[-1]-base[-1]))
