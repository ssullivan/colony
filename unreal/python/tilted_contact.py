"""A small residual arrival-time head for the first-contact scheduler."""
import json
import numpy as np

PARENTS = ('hybrid_world','hybrid_hash','surge','course','boundary','dynamics','source','vision')
FEATURES = ['bias','time_at_power','spin_rate','axis_y','mark_radius']


def inputs(eta,omega,radius):
    """Available at decision time, including during a visual gap."""
    rate = float(np.linalg.norm(omega))
    t = np.asarray(eta)
    return np.stack(np.broadcast_arrays(1.,np.clip(t-1.7,-1,1),
                    np.clip(rate-1.5,-1,1),abs(omega[1])/max(.01,rate)-.5,
                    np.clip(10*(radius-.425),-1.,1.)),axis=-1)


def correction(model,eta,omega,radius):
    return np.clip(inputs(eta,omega,radius)@np.asarray(model['weights']),-.4,.65)


def load_timing(path,spec):
    model = json.loads(path.read_text())
    if (model['version']!=1 or model['features']!=FEATURES or
        model['parents']!={k:spec[k] for k in PARENTS} or len(model['weights'])!=len(FEATURES)
        or not np.isfinite(model['weights']).all()):
        raise ValueError('Incompatible or invalid tilted-contact model')
    return model
