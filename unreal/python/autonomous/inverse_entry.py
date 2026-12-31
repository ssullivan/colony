"""Fit a four-segment approach to a moving painted face with earlier corner clearance."""
import numpy as np

from .clearance_study import residual
from .hull_rollout import HULL, SUBSTEPS

LOCK = 14  # number of original 20 Hz commands to keep
ROUNDS = 50


def settle(backend,state,track,seq,info):
    """Nudge unsent fins to cross the face decisively at the same physics step."""
    start = info['refine_tick']
    tick = round(info['seconds']*120)-1
    if tick<start*SUBSTEPS or info['angle']>=25.:
        return seq,info
    center,rot = track.predict(np.arange(len(seq)*SUBSTEPS)*(1./120))
    center[:,0] -= track.range_correction
    normal = rot[tick,:,0]
    trial = seq.copy()
    for _ in range(3):
        u = np.broadcast_to(trial,(5,*seq.shape)).copy()
        u[1:,start:,1:] += np.eye(4)[:,None,:]*.0001
        path,pose = backend.rollout(*state[:4],u,state[-1])
        reach = abs(np.einsum('i,bij->bj',normal,pose[:,tick]))@HULL
        gap = -(path[:,tick]-center[tick])@normal-reach-.425
        grad = (gap[1:]-gap[0])/.0001
        if grad@grad<1.e-8:
            return seq,info
        trial[start:,1:] += (-.012-gap[0])*grad/(grad@grad)
        trial = trial.clip(-1.,1.)
    if abs(trial-seq).max()>.01:
        return seq,info
    path,pose = backend.rollout(*state[:4],trial[None],state[-1])
    hit,angle,_ = backend.contact(path,pose,center,rot,edges=True)
    if hit[0]!=tick or angle[0]>=25.:
        return seq,info
    return trial,dict(info,angle=float(angle[0]),settled=True)


def initial(track,eta,direction,pick,center,rot):
    """Draw adjacent landing times, contact points and approach velocities."""
    rng = np.random.default_rng(59)
    n = 20
    idx = int(np.round(eta*120))+rng.integers(-6,7,n)
    radius = rng.uniform(.17,.214,n)
    aim = -np.sign(track.axis)*rng.uniform(.02,.13,(n,2))
    aim[:,pick] = -np.sign(track.axis[pick])*.17
    aim *= radius[:,None]/np.linalg.norm(aim,axis=1,keepdims=True)
    local = np.column_stack((np.full(n,-.422),aim))
    contact = center[idx]+np.einsum('bij,bj->bi',rot[idx],local)
    velocity = np.column_stack((rng.uniform(.45,1.25,n),direction[None,:]+rng.normal(size=(n,2))*.45))
    velocity *= 1.55/np.linalg.norm(velocity,axis=1,keepdims=True)
    # Brake duration followed by four independent sets of fin commands.
    params = rng.normal(size=(n,17))*.1
    params[:,0] = max(0.,(eta-2.6)*.6)+rng.random(n)*.3
    params[:,1::4] *= 3.
    params[:,4::4] *= 3.
    return idx,contact,velocity,params


def iterations(state,track,backend,prefix,eta,goal,*,count=6,rounds=ROUNDS):
    """Fit velocity first, then minimize paint error with a clearance penalty."""
    if not 2.3<eta<11. or not 1<=count<=20 or prefix.shape!=(LOCK,5):
        raise ValueError('Invalid approach time, population or motor history')
    ticks = int(np.ceil(eta*20))+5
    center,rot = track.predict(np.arange(ticks*SUBSTEPS)/120)
    center[:,0] -= track.range_correction
    times,points,velocity,x = (a[:count] for a in initial(track,eta,*goal,center,rot))
    bins = np.minimum(3,np.arange(ticks)*4//int(eta*20))
    scale = np.r_[.35,np.tile([.6,.25,.25,.6],4)]
    eps = .0002
    stencil = np.vstack((np.zeros(17),np.eye(17)*scale*eps))
    group = len(stencil)
    sample = np.repeat(times,group)
    rows = np.arange(len(sample))
    best = None
    cost = np.inf
    keep = x.copy()
    prior = np.full(count,np.inf)
    damp = np.full(count,.01)
    shifts = [(np.array(off)*2-1)*.003 for off in np.ndindex(2,2,2)]
    for step in range(rounds):
        flat = (x[:,None,:]+stencil).reshape(-1,17)
        u = np.empty((len(flat),ticks,5))
        u[:,:,0] = 1-2*np.clip(flat[:,0,None]*20-np.arange(ticks),0,1)
        u[:,:,1:] = flat[:,1:].reshape(-1,4,4)[:,bins]
        u[:,:LOCK] = prefix
        path,pose = backend.rollout(*state[:4],u,state[-1])
        if step<15:
            pos = path[rows,sample]
            speed = (pos-path[rows,sample-SUBSTEPS])*20
            R = pose[rows,sample]
            local = np.einsum('bji,bj->bi',R,rot[sample,:,0])
            ext = np.sign(local[::group])*HULL
            ext[:,1:] *= np.clip((step-5)/4,0,1)
            tip = pos+np.einsum('bij,bj->bi',R,np.repeat(ext,group,axis=0))
            weight = .35 if step<10 else .12
            values = np.column_stack((tip,weight*speed)).reshape(count,group,6)
            objective = np.column_stack((points,weight*velocity))
            J = ((values[:,1:]-values[:,:1])/eps).transpose(0,2,1)
            diff = objective-values[:,0]
            lhs = J@J.transpose(0,2,1)+np.eye(6)*(.02 if step<8 else .0004)
            delta = np.linalg.solve(lhs,diff[:,:,None])
            adj = (J.transpose(0,2,1)@delta)[:,:,0]
            x += scale*adj/np.maximum(1.,abs(adj).max(axis=1,keepdims=True))
        else:
            values = residual(path,pose,center,rot,sample,group,.005).reshape(count,group,-1)
            jt = (values[:,1:]-values[:,:1])/eps
            diff = -values[:,0]
            score = (diff**2).sum(1)
            good = score<=prior
            damp = np.clip(damp*np.where(good,.5,3.),1.e-7,1.e3)
            prior = np.minimum(score,prior)
            keep[good] = x[good]
            lhs = jt@jt.transpose(0,2,1)+np.eye(17)*damp[:,None,None]
            adj = np.linalg.solve(lhs,jt@diff[:,:,None])[:,:,0]
            update = scale*adj/np.maximum(1.,abs(adj).max(axis=1,keepdims=True)*2.)
            x = np.where(good[:,None],x+update,keep)
        x[:,0] = x[:,0].clip(0.,eta-1.)
        x[:,1:] = x[:,1:].clip(-1.,1.)
        if step<10:
            yield None
            continue
        # Recheck actual first contact over the whole hull, including the prefix.
        full = path[::group],pose[::group]
        tick,angle,_ = backend.contact(*full,center,rot,edges=True)
        errors = [angle]*4
        for shift in shifts:
            errors.append(backend.contact(*full,center+shift,rot,edges=True)[1])
        errors = np.array(errors)
        loss = ((errors>25.3)+.6*np.minimum(errors/30.,3.)**2).mean(0)
        b = loss.argmin()
        if loss[b]<cost and tick[b]>=0:
            cost = float(loss[b])
            best = u[b*group].clip(-1.,1.),dict(angle=float(angle[b]),cost=cost,
                seconds=float((tick[b]+1)/120),params=flat[b*group].tolist(),iteration=step,
                route='inverse',inverse_tick=LOCK,delay_s=0.,advance_s=0.)
        yield best


def recover(search,state,track,backend,phase_time):
    """Plan ahead using the frozen observation, sending each original command in order."""
    from .hull_plan import peak_window
    # A fixed reference for phase wrapping. peak_window finds the first
    # reachable turn from distance, then scores the next twelve crossings.
    eta,goal = peak_window(track,3.)
    # Horizontal crossings still produced a late, invalid contact in Unreal.
    # Infer travel from the fitted outline, never from a task label.
    travel = np.argmax(abs(goal[0]))
    if travel!=1 or not 5.<=eta<11. or abs(track.axis[travel])<=np.sqrt(.5):
        yield from search
        return
    start = tuple(np.copy(a) for a in state)
    pending = []
    remaining = ROUNDS
    batch = (ROUNDS+LOCK//2)//(LOCK//2+1)
    # The original search needs no new observations. Buffer its first 15 plans
    # over eight updates so the solver can use the exact motor history.
    for tick in range(LOCK+1):
        if tick<=LOCK//2:
            for _ in range(2 if tick<LOCK//2 else 1):
                proposal = next(search,None)
                if proposal is None:
                    yield from pending
                    return
                pending.append(proposal)
            if tick==LOCK//2:
                seq,info = pending[-1]
                # Leave close approaches to the cheaper late steering search.
                if info['angle']<=30.:
                    yield from pending
                    yield from search
                    return
                solver = iterations(start,track,backend,seq[:LOCK],eta,goal)
        if tick>=LOCK//2:
            for _ in range(min(batch,remaining)):
                result = next(solver)
                remaining -= 1
            if tick==LOCK and result is not None:
                candidate,stats = result
                if stats['angle']<25.3 and stats['cost']<1.:
                    stats['advance_s'] = phase_time-eta
                    yield candidate,stats
                    return
        yield pending.pop(0)
    yield from search
