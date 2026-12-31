"""Update the expected hull contact from observed relative motion."""
import argparse
import math
from pathlib import Path

import numpy as np
import torch

from .benchmark import fingerprint
from .landing import axes,fit,predictor
from .policy import DT


def features(crossing,axis,eta,gap):
    offsets,velocity,gyro,forward = crossing
    frame = axes(axis)
    motion = frame@offsets.numpy()
    speed = frame@velocity.numpy()
    relative = speed-2*(motion[:,1]-motion[:,0])
    acceleration = 4*(motion[:,2]-2*motion[:,1]+motion[:,0])
    horizon = eta+.1
    # Current position of the swimmer relative to the cube and a short
    # extrapolation. The network learns the residual up to first contact.
    coast = -motion[:,0]+relative*min(horizon,.4)
    return torch.tensor(np.column_stack((
        -motion[:,0],relative,acceleration,speed,frame@gyro.numpy(),coast,
        np.full(2,eta),np.full(2,forward),np.full(2,gap),[1.,0.]
    )),dtype=torch.float32)


def correction(predicted,axis,eta):
    """Bound changes to the clearance aim as control authority falls."""
    diagonal = np.clip((.95-max(abs(axis)))/.16,0.,1.)
    goal = np.array([.17,.035+.07*diagonal])
    error = goal-np.asarray(predicted)
    change = np.sign(error)*np.maximum(abs(error)-.02,0.)
    delta = np.clip(change*1.15,-.10,.10)
    gain = np.clip(min(1.1-eta,eta-.2)/.15,0.,1.)
    return gain*(delta@axes(axis))


def samples(panels,*,check=None):
    from course_hold import InertialTrack
    from propulsion_report import events
    from .facet_memory import FaceTrack
    from .outer_audit import worker_log
    from .replay import recordings
    rows = []
    families = set()
    for group,panel in enumerate(panels):
        touches = events(worker_log(panel))[1]
        for e in recordings(panel):
            family = e['seed']%(61<<22)
            arm = 'rim_entry' if check is None else 'flight'
            if family in families or e['arm']!=arm or e['task']['lesson']!='cube':
                raise ValueError('Require independent clearance swims')
            if check is not None and e['flight_sha256']!=check.sha256:
                raise ValueError('Contact weights changed')
            families.add(family)
            point = touches[int(e['ack'][-1])][2:4][::-1]/100
            memory,body = FaceTrack(),InertialTrack()
            origin = np.zeros(3)
            start = len(rows)
            for i,row in enumerate(e['outer']):
                body.update(e['sensors'][i].numpy())
                origin += body.velocity*DT
                if i>=4:
                    memory.advance(e['general'][i][2])
                if row['mode_sync']!='neural' or not .2<=row['phase_time']<=1.1:
                    continue
                if not math.isclose(memory.rate,row['rate'],abs_tol=1.e-6):
                    raise ValueError('Track mismatch')
                m = e['motion'][i]
                crossing = (m-m.new_tensor(origin[[2,1]])[:,None],
                            m.new_tensor(body.velocity[[2,1]]),
                            m.new_tensor([-body.gyro[1],body.gyro[2]]),float(body.velocity[0]))
                x = features(crossing,memory.axis,row['phase_time'],row['gap'])
                if check is not None:
                    pred = check(x)
                    shift = correction(pred,memory.axis,row['phase_time'])
                    torch.testing.assert_close(torch.tensor(row['flight_inputs']),x,rtol=0,atol=1.e-6)
                    torch.testing.assert_close(torch.tensor(row['flight_point']),pred,rtol=0,atol=1.e-6)
                    np.testing.assert_allclose(row['flight_shift'],shift,rtol=0,atol=1.e-6)
                y = torch.tensor(axes(memory.axis)@point,dtype=torch.float32)
                rows.append((group,x,y))
            if len(rows)==start:
                raise ValueError('Missing feedback interval')
    groups,x,y = zip(*rows)
    return torch.tensor(groups),torch.stack(x),torch.stack(y),sorted(families)


def train(panels,out,device):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    groups,x,y,families = samples(panels)
    if len(set(groups.tolist()))<2:
        raise ValueError('Hold out complete panels')
    print(device,len(families),len(x),'coast cm',100*(x[:,:,5]-y).abs().mean(0))
    scores = []
    for deep in (False,True):
        pred = torch.zeros_like(y)
        for g in groups.unique():
            test = groups==g
            pred[test] = predictor(fit(x[~test],y[~test],deep,device))(x[test])
        error = (pred-y).abs().mean(0)
        print('MLP' if deep else 'linear','cm',100*error,flush=True)
        scores.append((float(error.mean()),deep))
    data = fit(x,y,min(scores)[1],device)
    data.update(dt=DT,families=families,flight_version=1)
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(data,out)


def load(path):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data.get('flight_version')!=1 or data['dt']!=DT:
        raise ValueError('Incompatible feedback predictor')
    model = predictor(data)
    model.sha256 = fingerprint(path)
    return model


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--device',default='cuda')
    train(**vars(parser.parse_args()))
