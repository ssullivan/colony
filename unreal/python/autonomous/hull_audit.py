"""Replay measured controls without feeding back subsequent poses."""
from pathlib import Path
import argparse
from time import perf_counter

import numpy as np

from course_hold import InertialTrack
from propulsion_report import events
from .hull_rollout import motor_state,rollout,cube_rotation,first_contact,forecast,STEP
from .facet_memory import FaceTrack
from .solid_trial import conditions
from .outer_audit import worker_log,clocks,write
from .replay import recordings


def attitude(frame):
    x,y,z,w = frame[1:]
    s = np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
    return np.eye(3)+2*(w*s+s@s)


def audit(panel,plans=False,backend=None,rounds=1,outline=False,correction=None,edges=False):
    log = worker_log(panel)
    states,touches,labels,_ = events(log)
    frames,times = clocks(log)
    for e in recordings(panel):
        if e['task']['worker_hz']!=120 or tuple(e['task']['water'])!=(100,100,0,0,0,1.,0):
            raise ValueError('Require neutral fine-spin trials')
        i = next(i for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
        body = InertialTrack()
        origin = np.zeros(3)
        memory = FaceTrack()
        from .facet_control import FAST_HULL_ARMS
        memory.fast = e['arm'] in FAST_HULL_ARMS
        if outline:
            from .cube_outline import Outline
            from projection import Vision
            calibration = Vision('warped','matched',1024,.25,3.)
            images = np.load(e['source'],mmap_mode='r')
            tracker = Outline(correction)
        for j,s in enumerate(e['sensors'][:i+1]):
            body.update(s.numpy())
            origin += body.velocity*.05
            if outline:
                tracker.observe(images[j],body,origin,e['motion'][j],j==i,calibration)
            if j>=4:
                memory.advance(e['general'][j][2])
        commands = e['sent'].numpy()
        motors = motor_state(s.numpy(),commands[:i,4])
        path,poses = rollout(body.R,body.velocity,body.gyro,motors,commands[None,i:],origin)
        keys = e['ack'][i:].tolist()
        actual = np.stack([labels[k][:3] for k in keys])/100.
        rotations = np.stack([attitude(frames[k]) for k in keys])
        delta = (path[0,5:-6:6]+actual[0]-actual[1:])*100
        heading = np.linalg.norm(poses[0,5:-6:6,:,0]-rotations[1:,:,0],axis=1)
        meta = conditions(e['seed'],'cube')
        tilt = np.radians(meta['tilt_deg'])
        axis = np.array([-np.cos(tilt),np.sin(tilt)])*meta['spin_sign']
        mark = states[keys[0]]
        phase = np.arctan2(mark[1:3]@axis,-mark[0])
        rate = 2*np.pi/e['task']['spin'][0]
        # Collision callback follows the physics step. The beacon is
        # at the pose sampled at the beginning of that step.
        t = STEP*np.arange(path.shape[1])
        controls = np.stack([labels[k][3:] for k in keys])/100.
        controls = np.vstack((controls,2*controls[-1]-controls[-2]))
        target = np.stack([np.interp(t,.05*np.arange(len(controls)),col)
                           for col in controls.T],axis=1)-actual[0]
        hit,angle,corner = first_contact(path,poses,target,cube_rotation(axis,phase+rate*t))
        measured = times[keys[-1]]-frames[keys[0]][0]
        dt = (hit[0]+1)*STEP-measured if hit[0]>=0 else np.nan
        offsets = e['motion'][i].numpy()-origin[[2,1],None]
        center,orientation = forecast(offsets,e['outer'][i]['gap'],body.R,memory.axis,
                                      np.arctan2(memory.phase[1],memory.phase[0]),memory.rate,t)
        track = None
        if outline:
            track = tracker.estimate(center[0,0],memory.axis,np.arctan2(memory.phase[1],memory.phase[0]),
                                     memory.rate,calibration)
            if track is not None:
                center,orientation = track.predict(t)
        optical,estimate,_ = first_contact(path,poses,center,orientation)
        at = int(round(measured/STEP))-1
        error = (center[at]-target[at])*100
        spread = np.degrees(np.arccos(np.clip(-orientation[at,:,0]@touches[keys[-1]][4:],-1.,1.)))
        result = dict(seed=e['seed'],seconds=(len(keys)-1)*.05,
                   start_deg=np.degrees(np.linalg.norm(body.R[:,0]-rotations[0,:,0])),
                   end_deg=np.degrees(heading[-1]),x_cm=delta[-1,0],y_cm=delta[-1,1],z_cm=delta[-1,2],
                   end_cm=np.linalg.norm(delta[-1]),worst_cm=max(np.linalg.norm(delta,axis=1)),
                   time_ms=1000*dt,predicted=angle[0],actual=e['error_deg'],
                   matched=int((angle[0]<=180/7)==(e['terminal']=='paint')),
                   depth_cm=error[0],side_cm=np.linalg.norm(error[1:]),phase_deg=spread,
                   optical_ms=(optical[0]-at)*1000*STEP if optical[0]>=0 else np.nan,
                   estimated=estimate[0],optical_match=int(optical[0]>=0 and (estimate[0]<=180/7)==(e['terminal']=='paint')))
        if outline:
            result['fitted'] = int(track is not None)
        if edges:
            from .hull_rollout import clipped_contact
            _,clipped,_ = clipped_contact(path,poses,target,cube_rotation(axis,phase+rate*t),
                                         hit,angle.copy(),corner)
            result.update(arm=e['arm'],clipped_deg=clipped[0])
        if plans:
            from .hull_plan import plan
            args = ((body.R,body.velocity,body.gyro,motors,origin),offsets,e['outer'][i]['gap'],
                    memory.axis,np.arctan2(memory.phase[1],memory.phase[0]),memory.rate,e['outer'][i]['phase_time'])
            start = perf_counter()
            cmd,info = plan(*args,rounds=rounds,track=track)
            result['numpy_ms'] = 1000*(perf_counter()-start)
            if backend is not None:
                start = perf_counter()
                other,stats = plan(*args,backend=backend,rounds=rounds,track=track)
                result['native_ms'] = 1000*(perf_counter()-start)
                np.testing.assert_allclose(other,cmd,atol=1.e-10,rtol=0.)
                for key in ('angle','seconds','cost'):
                    np.testing.assert_allclose(stats[key],info[key],atol=1.e-8,rtol=0.)
            trial,orient = rollout(body.R,body.velocity,body.gyro,motors,cmd[None],origin)
            u = STEP*np.arange(trial.shape[1])
            target = np.stack([np.interp(u,.05*np.arange(len(controls)),col)
                               for col in controls.T],axis=1)-actual[0]
            target += np.maximum(u[:,None]-.05*(len(controls)-1),0.)*(controls[-1]-controls[-2])/.05
            first,err,_ = first_contact(trial,orient,target,cube_rotation(axis,phase+rate*u))
            result.update(planned=info['angle'],counterfactual=err[0],extra_s=(first[0]+1)*STEP-measured)
        yield result


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('panels',nargs='+',type=Path)
    parser.add_argument('--plans',action='store_true')
    parser.add_argument('--native',action='store_true')
    parser.add_argument('--outline',action='store_true')
    parser.add_argument('--edges',action='store_true',help='Compare vertex and edge impact locations')
    parser.add_argument('--rounds',type=int,choices=range(1,5),default=1)
    args = parser.parse_args()
    backend = None
    if args.native:
        from .hull_native import Native
        backend = Native()
    rows = [row for panel in args.panels for row in audit(panel,args.plans or args.native,backend,args.rounds,
                                                         args.outline,edges=args.edges)]
    write(args.output,rows)
    for k in list(rows[0])[1:]:
        if k in ('predicted','actual','matched','estimated','optical_match','arm'):
            continue
        print(k,np.round(np.nanpercentile([abs(r[k]) for r in rows],[50,95,100]),4))
    print('matched',sum(r['matched'] for r in rows),'of',len(rows),
          'unresolved',sum(np.isnan(r['time_ms']) for r in rows))
    if args.edges:
        print('mean absolute angle error (vertex, edge)',
              *[np.mean([abs(r[k]-r['actual']) for r in rows]) for k in ('predicted','clipped_deg')])
    print('optical',sum(r['optical_match'] for r in rows),'of',len(rows),
          'unresolved',sum(np.isnan(r['optical_ms']) for r in rows))
    if args.plans or args.native:
        print('actual, planned and simulated hits',*[sum(r[k]<=180/7 for r in rows)
                                                   for k in ('actual','planned','counterfactual')])
