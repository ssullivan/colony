"""Timing calibration learned from frozen, first-person Unreal swim traces."""
import numpy as np


def features(pred,body,ring):
    # Only tracker state and odometry. Never pass trial labels or true range.
    delta = np.asarray(pred['position'])-body
    velocity = np.asarray(pred['velocity'])
    radius = pred['radius']
    return np.array([np.linalg.norm(delta),delta[0],np.linalg.norm(delta[1:]),
                     np.linalg.norm(velocity),velocity@delta/max(.1,np.linalg.norm(delta)),
                     np.sqrt(sum(pred['variance'])),pred['confidence'],pred['age'],
                     radius,float(ring),*pred['prob']],dtype=np.float32)


def estimate(weights,x):
    center,scale,a,b,c,d = weights
    h = np.tanh(a@np.clip((x-center)/scale,-4,4)+b)
    return float((c@h+d)[0])


def adjusted_lead(eta,original,pred):
    # Short, uncertain tracks must not produce a large steering change.
    trust = max(0.,1-pred['age']/.5)*min(1.,pred['confidence']/.55)
    limit = .95 if pred['direction'] is not None else .4
    return float(original+.65*trust*(np.clip(eta,0.,limit)-original))


def calibrated_windows(windows,eta,gap,speed,drive,quality):
    # Shift the requested window into the original controller's clock.
    # Preserve the relative motor costs of cruise, slow, brake and reverse.
    retain,gain = drive
    cruise = np.clip(1.6*gain/(1-retain),.85,1.6)
    nominal = gap/cruise+(cruise-speed)*.05/(1-retain)/cruise
    shift = float(np.clip(eta-nominal,-.35,.35)*min(1.,quality/.6))
    return [max(.01,w-shift) for w in windows],shift


def variant(state,arm):
    # All three arms use exactly the same frozen policy and perception weights.
    result = dict(state)
    if arm=='learned':
        if 'swim_timing' not in result:
            raise ValueError('Missing learned timing heads')
        result['attention_mode'] = 'stereo'
    else:
        result.pop('swim_timing',None)
        result['attention_mode'] = arm
    return result


def trial_order(row):
    return [(row+i)%3 for i in range(3)]
