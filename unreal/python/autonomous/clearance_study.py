"""Study predicted cube misses offline by fitting the final approach to a clear contact.

The smooth approximation only proposes motor commands. The full first-contact
kernel ranks them, including earlier collisions and target position uncertainty.
"""
import numpy as np

from .hull_rollout import HULL, SUBSTEPS, STEP, cube_rotation


def residual(path,pose,center,rot,ticks,group,margin):
    """Pull the leading vertex inward while clearing the preceding sweep."""
    rows = np.arange(len(ticks))
    R = pose[rows,ticks]
    local = np.einsum('bji,bj->bi',R,rot[ticks,:,0])
    # Keep the support vertex fixed within each finite difference stencil.
    vertex = np.repeat(np.sign(local[::group])*HULL,group,axis=0)
    tip = path[rows,ticks]+np.einsum('bij,bj->bi',R,vertex)
    p = np.einsum('bi,bij->bj',tip-center[ticks],rot[ticks])
    earlier = ticks[:,None]-np.arange(1,24)
    rel = path[rows[:,None],earlier]-center[earlier]
    q = np.einsum('bti,btij->btj',rel,rot[earlier])
    axes = rot[earlier].transpose(0,1,3,2)@pose[rows[:,None],earlier]
    gap = (abs(q)-abs(axes)@HULL-.425).max(-1)
    return np.column_stack(((p[:,0]+.421)*4,p[:,1:]*.18,np.minimum(gap-margin,0)*4))


def corrections(backend,state,seq,center,rot,start,tick,*,knots=4,rounds=40,margin=.005):
    """Try nearby contact times with independent damped least squares steps."""
    if not 0<start<len(seq) or not 0<=tick<len(center) or len(center)!=len(seq)*SUBSTEPS:
        raise ValueError('Invalid steering interval')
    cut = start*SUBSTEPS
    times = tick-cut+np.arange(-4,6)
    times = times[(times>=23)&(times<len(center)-cut)]
    if not len(times) or tick-cut<23:
        return
    _,_,saved = backend.prefix(state,seq[:start])
    base = seq[start:]
    n = len(times)
    width = knots*4
    group = width+1
    bins = np.minimum(knots-1,np.arange(len(base))*knots//((tick-cut)//SUBSTEPS))
    x = np.zeros((n,width))
    scale = np.tile([.5,.2,.2,.5],knots)
    eps = .0005
    stencil = np.vstack((np.zeros(width),np.diag(scale*eps)))
    damp = np.full(n,.01)
    keep = x.copy()
    best = np.full(n,np.inf)
    for _ in range(rounds):
        perturb = (x[:,None,:]+stencil).reshape(-1,knots,4)
        u = np.broadcast_to(base,(n*group,*base.shape)).copy()
        u[:,:,1:] += perturb[:,bins]
        path,pose = backend.resume(saved,u)
        cost = residual(path,pose,center[cut:],rot[cut:],np.repeat(times,group),group,margin)
        cost = cost.reshape(n,group,-1)
        diff = -cost[:,0]
        score = (diff**2).sum(1)
        good = score<=best
        damp = np.clip(damp*np.where(good,.58,3.),1.e-7,1.e3)
        best = np.minimum(score,best)
        keep[good] = x[good]
        # Test even rejected steps against the exact, discontinuous contact rule.
        yield u[::group].clip(-1.,1.)
        jt = (cost[:,1:]-cost[:,:1])/eps
        lhs = jt@jt.transpose(0,2,1)+np.eye(width)*damp[:,None,None]
        adj = np.linalg.solve(lhs,jt@diff[:,:,None])[:,:,0]
        step = scale*adj/np.maximum(1.,abs(adj).max(axis=1,keepdims=True)*2.)
        x = np.where(good[:,None],x+step,keep)


def evaluate(backend,state,seq,center,rot,start,tick,*,axis=None,radius=.003,**options):
    """Rank each complete trajectory, including the already executed prefix."""
    def rank(cmd):
        path,pose = backend.rollout(*state[:4],cmd,state[4])
        ticks,angle,_ = backend.contact(path,pose,center,rot,edges=True)
        errors = [angle]*4
        for off in np.ndindex(2,2,2):
            shift = (2*np.array(off)-1)*radius
            errors.append(backend.contact(path,pose,center+shift,rot,edges=True)[1])
        if axis is not None:
            for delta in (-.015,.015):
                errors.append(backend.contact(path,pose,center,rot@cube_rotation(axis,delta),edges=True)[1])
        errors = np.stack(errors)
        loss = ((errors>25.)+.6*np.minimum(errors/30,3)**2).mean(0)
        if axis is not None:
            loss += .001*errors.max(0)**2
        return ticks,angle,loss

    times,angles,cost = rank(seq[None])
    best = seq,float(cost[0]),float(angles[0]),int(times[0])
    for tail in corrections(backend,state,seq,center,rot,start,tick,**options):
        cmd = np.broadcast_to(seq,(len(tail),*seq.shape)).copy()
        cmd[:,start:] = tail
        times,angles,cost = rank(cmd)
        j = cost.argmin()
        if cost[j]<best[1]:
            best = cmd[j].copy(),float(cost[j]),float(angles[j]),int(times[j])
    return best


def capture(panel,*,continuous=False):
    """Freeze each last route while verifying the deployed controller's decisions."""
    from unittest.mock import patch
    from . import hull_plan
    from .interception import verify
    from .hull_windows import events, worker_log, recordings, reference

    episodes = recordings(panel)
    if not episodes or any(e['arm']!='surface_burst' or e['task']['lesson']!='cube'
                           or 'hull_plan' not in e['outer'][78] for e in episodes):
        raise ValueError('Expected cube approaches with planning at tick 78')
    original = hull_plan.refine_route
    saved = []

    def record(search,state,track,backend):
        initial = tuple(map(np.copy,state))
        for count,(seq,info) in enumerate(original(search,state,track,backend),1):
            yield seq,info
        saved.append((initial,track,seq,count))

    with patch.object(hull_plan,'refine_route',record):
        verify(panel,'surface_burst',shapes=['cube'])
    states,_,labels,_ = events(worker_log(panel))
    for e,(state,track,seq,count) in zip(episodes,saved,strict=True):
        times = STEP*np.arange(len(seq)*SUBSTEPS)
        center,rot = track.predict(times)
        center[:,0] -= track.range_correction
        measured = reference(e,78,labels,states)
        truth = measured if continuous else measured(times)
        yield e['seed'],state,seq,track,center,rot,truth,count,e['error_deg']


def compare(seed,state,seq,track,center,rot,truth,count,live):
    from .hull_native import Native
    from .steering_study import check_commands
    backend = Native(shape=2)
    path,pose = backend.rollout(*state[:4],seq[None],state[4])
    tick,angle,_ = backend.contact(path,pose,center,rot,edges=True)
    if tick[0]<0:
        raise ValueError('Expected a predicted impact')
    actual = backend.contact(path,pose,*truth,edges=True)[1][0]
    row = dict(seed=seed,live=live,forecast=angle[0],reference=actual,issued=count)
    for mode in ('early','late','guarded'):
        # Early measures sensitivity only. It can change commands already sent.
        start = 42 if mode=='early' else max(count+1,int(tick[0])//SUBSTEPS-40)
        cmd = seq
        predicted = angle[0]
        if predicted>180/7 and tick[0]-start*SUBSTEPS>=23:
            cmd,_,predicted,_ = evaluate(backend,state,seq,center,rot,start,int(tick[0]),
                                         axis=track.axis if mode=='guarded' else None)
            check_commands(seq,cmd,start)
        p,r = backend.rollout(*state[:4],cmd[None],state[4])
        row[mode+'_start'] = start
        row[mode+'_forecast'] = predicted
        row[mode+'_reference'] = backend.contact(p,r,*truth,edges=True)[1][0]
    return row


def screen(seed,state,seq,track,center,rot):
    """Screen crossing choices using only the forecast available to the fish."""
    from concurrent.futures import ThreadPoolExecutor
    from copy import copy
    from itertools import product
    from .hull_native import Native
    from .hull_plan import peak_window,proposals
    backend = Native(shape=2)
    path,pose = backend.rollout(*state[:4],seq[None],state[4])
    _,angle,_ = backend.contact(path,pose,center,rot,edges=True)
    if angle[0]<=180/7:
        return
    eta,(direction,pick) = peak_window(track,3.)
    j = np.argmax(abs(direction))

    def route(option):
        finish,offset,tilt,correct = option
        fitted = copy(track)
        if correct:
            fitted.depth -= track.range_correction
        d = direction.copy()
        d[1-j] = np.sign(track.axis[1-j])*tilt
        d /= np.linalg.norm(d)
        search = proposals(state,None,0.,track.axis,track.phase,track.rate,eta+offset,
                           backend=backend,track=fitted,rounds=2,count=96,rolling=True,
                           tangent=True,returning=True,turns=0,finish=finish,
                           position_margin=.005,nominal_weight=4.,revisions_limit=25,
                           cross_goal=(d,pick))
        for _,info in search:
            pass
        return dict(seed=seed,finish_s=finish,offset_s=offset,diagonal=int(tilt),
                    corrected=int(correct),forecast_deg=info['angle'],cost=info['cost'])

    options = product((.55,1.35,1.85),(-.02,0.,.02),(0.,1.),(True,False))
    with ThreadPoolExecutor(max_workers=4) as pool:
        yield from pool.map(route,options)


if __name__=='__main__':
    import argparse
    from pathlib import Path
    from .outer_audit import write
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--screen',action='store_true',help='Compare 36 initial routes per predicted miss')
    args = parser.parse_args()
    inputs = [data for panel in args.panels for data in capture(panel)]
    if len({data[0] for data in inputs})!=len(inputs):
        raise ValueError('Repeated start')
    if args.screen:
        rows = [row for data in inputs for row in screen(*data[:6])]
        if not rows:
            raise ValueError('No predicted misses to screen')
        write(args.out,rows)
        print(len(rows),'routes')
        raise SystemExit
    rows = [compare(*data) for data in inputs]
    write(args.out,rows)
    for key in ('live','reference','early_reference','late_reference','guarded_reference'):
        print(key,sum(r[key]<=180/7 for r in rows),len(rows))
