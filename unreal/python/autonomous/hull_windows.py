"""Retrospective search across six possible arrival windows on fast cubes."""
import argparse
from pathlib import Path
import numpy as np

from .hull_audit import conditions, events, worker_log
from .hull_native import Native
from .hull_plan import proposals
from .hull_report import search_inputs
from .hull_rollout import cube_rotation, STEP
from .outer_audit import write
from .replay import recordings


def reference(e,i,labels,states):
    """Scoring only. Extrapolate a sinusoid fitted to the recorded center."""
    keys = e['ack'].tolist()
    meta = conditions(e['seed'],'cube')
    tilt = np.radians(meta['tilt_deg'])
    axis = np.array([-np.cos(tilt),np.sin(tilt)])*meta['spin_sign']
    mark = states[keys[i]]
    phase = np.arctan2(mark[1:3]@axis,-mark[0])
    rate = 2*np.pi/e['task']['spin'][0]
    times = (np.arange(len(keys))-i)*.05
    target = (np.stack([labels[k][3:] for k in keys])-labels[keys[i]][:3])/100.
    def basis(angle):
        return np.stack((np.ones_like(angle),np.cos(angle),np.sin(angle)),-1)
    omega = np.linspace(.60,1.50,901)[:,None]
    design = basis(omega*times)
    co = np.linalg.pinv(design)@target
    j = np.linalg.norm(design@co-target,axis=(1,2)).argmin()
    return lambda t:(basis(t*omega[j])@co[j],cube_rotation(axis,phase+rate*t))


def windows(panel,backend):
    states,_,labels,_ = events(worker_log(panel))
    for e in recordings(panel):
        if e['arm']!='hull_return':
            raise ValueError('Expected return window controller')
        i, = [j for j,t in enumerate(e['outer']) if 'hull_plan' in t]
        args,track = search_inputs(e,i,outline=True)
        measured = reference(e,i,labels,states)
        R,v,gyro,motors,pos = args[0]
        for turns in range(6):
            search = proposals(*args,track=track,backend=backend,rounds=2,tangent=True,
                               rolling=True,returning=True,turns=turns)
            _,initial = next(search)
            cmd,final = list(search)[-1]
            path,pose = backend.rollout(R,v,gyro,motors,cmd[None],pos)
            target,cube = measured(np.arange(path.shape[1])*STEP)
            tick,angle,_ = backend.contact(path,pose,target,cube,edges=True)
            seconds = (tick[0]+1)*STEP if tick[0]>=0 else None
            selected = abs(e['outer'][i]['hull_plan']['delay_s']-final['delay_s'])<1.e-6
            if selected:
                sent = e['sent'][i:].numpy()
                np.testing.assert_allclose(cmd[:len(sent)],sent,atol=1.e-6,rtol=0)
            yield dict(seed=e['seed'],turns=turns,selected=int(selected),initial_deg=initial['angle'],
                       initial_cost=initial['cost'],planned_deg=final['angle'],cost=final['cost'],
                       planned_s=final['seconds'],simulated_deg=angle[0],simulated_s=seconds,
                       extrapolated_s=max(0.,seconds-.05*(len(e['ack'])-i-1)) if seconds else None,
                       live_deg=e['error_deg'] if selected else None)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',nargs='+',type=Path)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    backend = Native()
    rows = [r for panel in args.panels for r in windows(panel,backend)]
    write(args.out,rows)
