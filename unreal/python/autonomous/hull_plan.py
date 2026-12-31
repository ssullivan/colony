"""Rank short motor sequences by predicted first contact on rotating surfaces."""
import numpy as np

from .hull_rollout import STEP, SUBSTEPS, rollout, first_contact, forecast, cube_rotation
from .landing import axes


def early_crossing(track,eta,stride=False):
    """Check the required forward speed one revolution before the planned crossing."""
    moderate = stride and 10.<track.rate<=11.5
    if not moderate and (track.rate<=11.5 or np.max(np.abs(track.axis))<.84):
        return None
    earlier = eta-2*np.pi/track.rate
    if 2.<earlier<=3.4 and 1.<(track.depth-.565)/earlier<(1.25 if moderate else 1.2):
        return earlier
    return None


class Approach:
    def __init__(self,rounds=1,outline=False,tangent=False,rolling=False,calibrated=False,returning=False,
                 windows=False,history=False,pose_study=False,ranked=False,feedback=False,guarded=False,solid=False,rings=False):
        self.rings = rings
        self.ring_log = []
        self.solid = solid
        self.feedback = feedback or guarded
        self.guarded = guarded
        self.recheck = None
        self.ranker = None
        if ranked:
            from .pose_student import Ranker
            self.ranker = Ranker()
            pose_study = True
        self.pose_study = pose_study
        self.policy = None
        if windows:
            from .window_policy import WindowPolicy
            self.policy = WindowPolicy()
        self.returning = returning
        self.rolling = rolling
        self.search = None
        self.tangent = tangent
        from .hull_native import Native,DLL
        self.backend = Native() if DLL.is_file() else None
        self.rounds = rounds
        self.outline = None
        if outline:
            from .cube_outline import Outline
            from .edge_calibration import Calibration
            self.outline = Outline(Calibration() if calibrated else None,extended=history)
        self.fin = 0.
        self.sequence = None
        self.cursor = 0
        self.checked_early = False

    def request(self,pace,motion,sensors,previous,eyes=None,prediction=None):
        from .hull_rollout import RESPONSE
        if self.rings:
            self.ring_log.append({})
        ring = self.rings and pace.ring_drive
        self.fin += (1.-(1.-RESPONSE)**SUBSTEPS)*(previous-self.fin)
        if self.sequence is None:
            drive = pace.correction
            alternate = None
            early = False
            peak = False
            ready = (getattr(pace,'initial_shape',None)==2 and getattr(pace,'crossing',None) is not None
                     and bool(getattr(drive,'trace',None)) and drive.trace[-1].get('mode_sync')=='neural'
                     and (drive.memory.rate or 0.)>5.4)
            if self.solid:
                from .cube_outline import PROJECTORS
                max_rate = getattr(pace,'surface_max_rate',8.5)
                shape = getattr(pace,'initial_shape',None)
                if shape==2 and getattr(pace,'burst',False):
                    max_rate = 17.
                trace = drive.trace[-1] if getattr(drive,'trace',None) else {}
                eta = trace.get('phase_time') or 0.
                stride = getattr(pace,'stride',False)
                peak = shape==2 and getattr(pace,'peak',False) and (drive.memory.rate or 0.)>11.5
                early = (shape==2 and getattr(pace,'early_crossing',False) and not self.checked_early
                         and 2.5<eta<(5.5 if peak else 3.85) and 2.5<pace.gap<(4.2 if peak else 3.6)
                         and not np.any(eyes) and (drive.memory.rate or 0.)>(10. if stride else 11.5))
                ready = (shape in PROJECTORS and shape!=5 and self.backend is not None
                         and getattr(pace,'crossing',None) is not None
                         and (trace.get('mode_sync') in ('corner','terminal','neural')
                              or (peak and early and trace.get('mode_sync')=='synchronize'))
                         and (early or (.9<eta<1.45 and pace.gap<1.8)))
                if ready and not ring:
                    if (getattr(pace,'sparse_spin',False) and not np.any(eyes)
                            and hasattr(drive.memory,'sparse_spin')):
                        alternate = drive.memory.sparse_spin()
                    estimated_rate = alternate[2] if alternate else drive.memory.rate
                    ready = 4.<(estimated_rate or 0.)<max_rate
                if ring:
                    shape = 5
                    trace = self.ring_log[-1]
                    orbit = getattr(motion.ring_track,'log',None)
                    y,z,rate = orbit[-1] if orbit else (0.,0.,0.)
                    depth = motion.depth-motion.origin[0] if motion.depth is not None else np.inf
                    limit = 2.45 if self.outline.blind_model is not None and not np.any(eyes) else 2.
                    ready = (self.backend is not None and .9<depth<=limit and np.hypot(y,z)>.5
                             and 4.<abs(rate)<max_rate and motion.track.velocity[0]>.9)
                if ready:
                    self.outline.projector = PROJECTORS[shape]
            if self.outline is not None:
                self.outline.observe(eyes,motion.track,motion.origin,prediction,ready,pace.optics.calibration)
            if not ready:
                return None
            body = motion.track
            state = body.R,body.velocity,body.gyro,np.r_[sensors[11:15],self.fin],motion.origin
            if ring:
                axis,phase = [1.,0.],np.arctan2(z,y)
            else:
                trace = drive.trace[-1]
                memory = drive.memory
                axis,rate = memory.axis,memory.rate
                phase = np.arctan2(memory.phase[1],memory.phase[0])
                if alternate:
                    axis,phase,rate = alternate
                depth = pace.gap+.425+.15*body.R[0,0]-.04
            track = None
            blind = getattr(pace,'blind_outline',False) and not np.any(eyes)
            if self.outline is not None:
                options = dict(blind_origin=motion.origin-body.velocity/48) if blind else {}
                if early and getattr(pace,'cadence',False):
                    options['cadence'] = True
                    options['diagonal'] = getattr(pace,'diagonal',False)
                    if peak:
                        options['peak'] = True
                track = self.outline.estimate(depth,axis,phase,rate,pace.optics.calibration,**options)
                if peak and early and track is None and depth>4.:
                    track = self.outline.estimate(depth-.5,axis,phase,rate,pace.optics.calibration,**options)
            if self.solid:
                from .cube_outline import correct_depth
                from .hull_native import Native
                if track is None:
                    return None
                if not blind or self.outline.blind_model is None:
                    correct_depth(track,shape)
                self.backend = Native(shape=shape)
            if ring:
                eta = (track.depth-.23)/body.velocity[0]
                if not .4<eta<=2.:
                    return None
                args = state,None,pace.gap,axis,phase,rate,eta
            else:
                args = state,pace.crossing[0].numpy(),pace.gap,axis,phase,rate,trace['phase_time']
            clearance = blind and getattr(pace,'blind_clearance',False)
            margin = .012 if clearance and getattr(pace,'axes_margin',False) and track.rate>8.5 else 0.
            if early:
                self.checked_early = True
                refine = peak and getattr(pace,'refine_route',False) and hasattr(track,'range_correction')
                if refine:
                    track.depth += track.range_correction
                earlier = early_crossing(track,args[-1],stride)
                diagonal = (getattr(pace,'diagonal',False) and track.rate>11.5
                            and np.max(abs(track.axis))<.84)
                if diagonal:
                    earlier = diagonal_window(track,args[-1])
                peak = peak and track.rate>11.5
                if peak and (earlier is None or earlier>7.5):
                    earlier = args[-1]
                    flank = 0.
                    self.search = None
                elif earlier is None:
                    return None
                elif diagonal:
                    flank = 0.
                    self.search = diagonal_search(*args[:-1],earlier,track=track,backend=self.backend)
                else:
                    flank = flank_direction(track.axis) if getattr(pace,'flank',False) else 0.
                    self.search = proposals(*args[:-1],earlier,backend=self.backend,track=track,rounds=2,
                                            rolling=True,tangent=True,returning=True,turns=0,
                                            finish=1.4 if flank else .65,flank=flank,
                                            position_margin=.006 if flank else .005,
                                            nominal_weight=4. if flank else 6.,
                                            revisions_limit=38 if getattr(pace,'flank',False) else 25)
                    if getattr(pace,'restart',False) and 10.<track.rate<=11.5:
                        self.search = recover_crossing(self.search,*args[:-1],earlier,track=track,
                                                       backend=self.backend,cross=pace.cross,
                                                       duel=getattr(pace,'duel',False))
                if peak:
                    if refine and getattr(pace,'slant',False) and use_slant(track):
                        self.search = slant_search(*args,track=track,backend=self.backend)
                    else:
                        self.search = peak_search(self.search,*args,track=track,backend=self.backend,original=earlier)
                        if refine and getattr(pace,'entry_choice',False) and track.rate>=13.5:
                            self.search = entry_search(self.search,*args,track=track,backend=self.backend)
                    if refine:
                        if getattr(pace,'inverse_entry',False) and track.rate>=13.5:
                            from .inverse_entry import recover
                            self.search = recover(self.search,state,track,self.backend,args[-1])
                        self.search = refine_route(self.search,state,track,self.backend)
            elif self.pose_study:
                from .pose_study import choose
                if self.backend is None or track is None or abs(track.rate-4*np.pi)>.2:
                    raise ValueError('Pose study requires a native backend and a half-second cube fit')
                solve = choose if self.ranker is None else self.ranker.choose
                self.sequence,info = solve(self.backend,state,track,args[-1])
                if self.feedback and info['seconds']>1.:
                    from .pose_feedback import Recheck
                    self.recheck = Recheck(self.backend,state,self.sequence,track,info['seconds'],guarded=self.guarded)
            elif self.policy is not None:
                self.search = compete(*args,backend=self.backend,track=track,policy=self.policy)
            elif (self.solid and shape==2 and getattr(pace,'finish_cube',False)
                  and track.rate>9.5):
                planner = reconsider_cube if getattr(pace,'reconsider_cube',False) else finish_cube
                if getattr(pace,'compare_turns',False):
                    planner = compare_turns
                self.search = planner(*args,backend=self.backend,track=track,position_margin=margin)
            elif self.solid and shape==4 and getattr(pace,'pair_glimpses',False) and track.rate>11.5:
                self.search = proposals(*args,track=track,backend=self.backend,rounds=2,rolling=True,
                                        tangent=True,returning=True,turns=1,finish=.85,position_margin=margin)
            elif self.solid and shape==2 and getattr(pace,'retry_cube',False) and track.rate>8.5:
                self.search = retry_cube(*args,backend=self.backend,track=track,tangent=clearance,
                                         refine=clearance and getattr(pace,'refine_retry',False),
                                         probe=clearance and getattr(pace,'sparse_spin',False),
                                         position_margin=margin)
            else:
                self.search = proposals(*args,backend=self.backend,rounds=self.rounds,track=track,
                      tangent=self.tangent or (clearance and shape==1),rolling=self.rolling,returning=self.returning,
                      near_margin=.016 if clearance and shape in (1,4) else 0.,
                      position_margin=margin if clearance and shape==3 else 0.,
                      spike_spread=getattr(pace,'spike_spread',0.) if self.solid and shape==1 else 0.,
                      center_tip=self.solid and shape==3 and getattr(pace,'refresh_arrival',False))
            if self.search is not None:
                self.sequence,info = next(self.search)
            if not self.rolling:
                self.search = None
            if track is not None:
                info.update(outline_px=track.pixels,depth_m=track.depth,axis=track.axis.tolist(),
                            phase=track.phase,rate=track.rate,center_error=track.residual)
            info.update(native=self.backend is not None,rounds=self.rounds)
            if early:
                info.setdefault('advance_s',args[-1]-earlier)
                if hasattr(track,'range_correction'):
                    info['range_correction_m'] = track.range_correction
                    if refine:
                        info['depth_m'] -= track.range_correction
                info['flank'] = flank
            if self.solid:
                info['shape_vote'] = shape
                if alternate:
                    info['sparse_rate'] = rate
                if blind:
                    history = self.outline.blind_frames if self.outline.dense else self.outline.frames
                    info['blind_s'] = self.outline.tick*.05-history[-1][0]
            trace['hull_plan'] = info
        elif self.recheck is not None:
            result = self.recheck.observe(self.outline,self.sequence,self.cursor,eyes,prediction,pace.optics.calibration)
            if result is not None:
                self.sequence,info = result
                pace.correction.trace[-1]['hull_update'] = info
                self.recheck = None
        elif self.search is not None:
            update = next(self.search,None)
            if update is None:
                self.search = None
            else:
                self.sequence,info = update
                trace = self.ring_log[-1] if ring else pace.correction.trace[-1]
                trace['hull_revision'] = info
        if self.cursor>=len(self.sequence):
            return None
        command = self.sequence[self.cursor]
        self.cursor += 1
        return command


def flank_direction(axis):
    """Offset against the horizontal component of a mostly vertical sweep."""
    y,z = axis
    return float(np.sign(y*z)) if abs(z)>abs(y) else 0.


def commands(params,ticks):
    # A continuous brake release time, followed by a powered approach.
    brake,pitch,yaw,sway,bend,turn = params.T[:,:,None]
    age = np.arange(ticks)[None,:]
    tail = 1.-2.*np.clip(brake-age,0.,1.)
    arc = np.clip((12.-age)/7.,-1.,1.)
    return np.stack([tail,np.zeros_like(tail),pitch+bend*arc,yaw+turn*arc,
                     sway*np.clip((24.-age)/6.,0.,1.)],-1).clip(-1.,1.)


def plan(*args,**kwargs):
    return next(proposals(*args,**kwargs))


def return_delay(track,eta):
    """Consider the next five turns if translation reinforces an extreme spin."""
    if track is None or track.rate<=9.5:
        return 0.
    delays = np.arange(6)*2*np.pi/track.rate
    t = eta+delays
    velocity = (track.predict(t+.01)[0]-track.predict(t-.01)[0])[:,1:]@track.axis/.02
    if velocity[0]<=.12:
        return 0.
    favorable = np.flatnonzero(velocity<-.10)
    return float(delays[favorable[0]]) if len(favorable) else 0.


def diagonal_window(track,eta):
    """Look for opposing translation before the leading corner blocks the paint."""
    j = np.linalg.norm(track.coefficients[1:],axis=0).argmax()
    _,s,k = track.coefficients
    windows = eta+np.arange(-1,7)*2*np.pi/track.rate
    a = windows*track.frequency
    speed = (s[j]*np.cos(a)-k[j]*np.sin(a))*np.sign(track.axis[j])*track.frequency
    # A sweep mostly along the direction of travel can be met just after reversal.
    if abs(track.axis[j])>.78 and speed[2]>.15:
        choice = 2
    elif speed[0]>.5:
        choice = 0
    else:
        choice = 1+np.argmin(speed[1:])
    return float(windows[choice])


def diagonal_search(*args,track,backend):
    eta,direction,pick = crossing_goal(track,args[-1])
    j = np.linalg.norm(track.coefficients[1:],axis=0).argmax()
    # Longer steering allows the fish to reach the side of a translating face.
    finish = 1.25 if eta>5. or (pick!=j and abs(track.axis[j])<=.78) else .55
    search = proposals(*args[:-1],eta,backend=backend,track=track,rounds=2,rolling=True,
                       tangent=True,returning=True,turns=0,finish=finish,position_margin=.004,
                       nominal_weight=6.,revisions_limit=35,cross_goal=(direction,pick))
    plan = next(search,None)
    while plan is not None:
        plan[1].update(diagonal=True,phase_shift_s=eta-args[-1])
        sent = yield plan
        plan = search.send(sent) if sent is not None else next(search,None)


def crossing_goal(track,eta):
    """Aim across the dominant direction of translation at a nearby paint phase."""
    j = np.linalg.norm(track.coefficients[1:],axis=0).argmax()
    sign = np.sign(track.axis[j])
    _,s,k = track.coefficients
    angle = track.frequency*eta
    along = (s[j]*np.cos(angle)-k[j]*np.sin(angle))*sign>0
    phase = 1.43 if along else -.04
    eta += (phase-(track.phase+eta*track.rate+np.pi)%(2*np.pi)+np.pi)/track.rate
    goal = np.zeros(2)
    goal[j] = sign*(-1 if along else 1)
    return eta,goal,1-j if along else j


def compete_crossings(active,alternate):
    """Give the challenger twelve ticks to improve without undoing sent commands."""
    a,b = next(active),next(alternate)
    for tick in range(5,17):
        choice = b if b[1]['cost']+.04<a[1]['cost'] else a
        yield choice
        sent = choice[0][tick]
        a,b = active.send(sent),alternate.send(sent)
    if b[1]['cost']<a[1]['cost']:
        yield b
        yield from alternate
    else:
        yield a
        yield from active


def recover_crossing(active,*args,track,backend,cross,duel=False):
    """After five commands restart a high-risk search from the executed prefix."""
    args = (tuple(np.array(x,copy=True) for x in args[0]),*args[1:])
    for _ in range(5):
        seq,info = next(active)
        yield seq,info
    if info['cost']<1.5:
        yield from active
        return
    eta = args[-1]
    goal = None
    if cross:
        eta,direction,pick = crossing_goal(track,eta)
        goal = direction,pick
    alternate = proposals(*args[:-1],eta,track=track,backend=backend,rounds=2,rolling=True,
                          tangent=True,returning=True,turns=0,prefix=seq[:5],finish=.6 if cross else .45,
                          position_margin=.005,nominal_weight=4. if cross else 6.,revisions_limit=38,
                          cross_goal=goal)
    def challenger():
        plan = next(alternate,None)
        while plan is not None:
            plan[1].update(restart=True,cross=cross,phase_shift_s=eta-args[-1])
            sent = yield plan
            plan = alternate.send(sent) if sent is not None else next(alternate,None)
    if duel:
        yield from compete_crossings(active,challenger())
    else:
        yield from challenger()


def refine_route(search,state,track,backend):
    """Keep the chosen crossing, then refine only unsent steering using corrected range."""
    R,v,w,m,P = (np.array(a,copy=True) for a in state)
    for seq,info in search:
        yield seq,info
    if not 2.4<=info['seconds']<=len(seq)*.05:
        return
    start = max(45,round((info['seconds']-1.85)*20))
    times = np.arange(len(seq)*SUBSTEPS)*STEP
    target,cube = track.predict(times)
    target[:,0] -= track.range_correction
    cases = [(target,cube)]
    for off in np.ndindex(2,2,2):
        cases.append((target+(2*np.array(off)-1)*.004,cube))
    for turn in (-.012,.012):
        cases.append((target,cube_rotation(track.axis,track.phase+times*track.rate+turn)))
    inverse = 'inverse_tick' in info
    if inverse:
        # A two millimetre shift in just one axis can change the first touching vertex.
        for off in np.vstack((np.eye(3),-np.eye(3))):
            cases.append((target+off*.002,cube))
    spread = [.035,.01,.01,.035]*2 if inverse else [.15,.05,.05,.15]*2
    limit = 25.35 if inverse else 24.8
    checkpoint = None
    cut = start*SUBSTEPS
    if getattr(backend,'can_resume',False):
        path,pose,saved = backend.prefix((R,v,w,m,P),seq[:start])
        # An early corner can already have made first contact in a perturbed case.
        # Only omit the prefix if it is clear in every scenario.
        if all(backend.contact(path,pose,c[:cut],r[:cut],edges=True)[0][0]<0 for c,r in cases):
            checkpoint = saved
            cases = [(c[cut:],r[cut:]) for c,r in cases]
    rng = np.random.default_rng(56)
    n = 96
    pop = np.zeros((n,8))
    taper = np.clip((np.arange(len(seq)-start)-12)/6,-1,1)
    # At most 39 commands have already been sent. Finish all revisions before start.
    batch = int(np.ceil(24/(start-39)))
    for it in range(24):
        if it:
            pop = pop[np.argsort(loss)[:8]][np.arange(n)%8]
        pop[8:] += rng.normal(size=(n-8,8))*spread*np.exp(-it/(6 if inverse else 8))
        tail = np.broadcast_to(seq[start:],(n,len(seq)-start,5)).copy()
        tail[:,:,1:] += pop[:,None,:4]+taper[None,:,None]*pop[:,None,4:]
        if checkpoint is None:
            cmds = np.broadcast_to(seq,(n,*seq.shape)).copy()
            cmds[:,start:] = tail
            path,pose = backend.rollout(R,v,w,m,cmds,P)
        else:
            path,pose = backend.resume(checkpoint,tail)
        loss = np.zeros(n)
        for j,(center,rotation) in enumerate(cases):
            tick,angle,_ = backend.contact(path,pose,center,rotation,edges=True)
            if not j:
                nominal = tick,angle
            loss += (4 if j==0 else 1)*((angle>limit)+.6*np.minimum(angle/30,3)**2)
        if inverse:
            # The face sweeps several centimetres per physics step. Avoid
            # relying on a grazing overlap at the predicted contact sample.
            from .hull_rollout import HULL
            idx = nominal[0].clip(0)
            rows = np.arange(n)
            normal = cases[0][1][idx,:,0]
            q = path[rows,idx]-cases[0][0][idx]
            reach = abs(np.einsum('bi,bij->bj',normal,pose[rows,idx]))@HULL
            distance = -(q*normal).sum(1)-reach-.425
            loss += np.minimum(30.,abs(distance+.012)*650.)
        if (it+1)%batch==0 or it==23:
            best = loss.argmin()
            hit = nominal[0][best]
            if checkpoint is not None and hit>=0:
                hit += cut
            chosen = np.vstack((seq[:start],tail[best])).clip(-1.,1.)
            revision = dict(info,angle=float(nominal[1][best]),
                seconds=float((hit+1)*STEP),cost=float(loss[best]/(len(cases)+3)),
                refine_tick=start,params=info['params']+pop[best].tolist())
            if inverse and it==23:
                from .inverse_entry import settle
                yield settle(backend,(R,v,w,m,P),track,chosen,revision)
            else:
                yield chosen,revision


def peak_window(track,eta):
    """Prefer a fast relative sweep that exposes the paint before a corner."""
    j = np.linalg.norm(track.coefficients[1:],axis=0).argmax()
    _,s,k = track.coefficients
    along = abs(track.axis[j])>np.sqrt(.5)
    sign = np.sign(track.axis[j])*(1 if along else -1)
    offset = 1.85 if along else -.5
    base = eta+(offset-(track.phase+eta*track.rate+np.pi)%(2*np.pi)+np.pi)/track.rate
    period = 2*np.pi/track.rate
    start = base+period*np.ceil((max(2.4,(track.depth-.565)/1.22)-base)/period)
    choices = start+period*np.arange(12)
    a = choices*track.frequency
    speed = (s[j]*np.cos(a)-k[j]*np.sin(a))*track.frequency*sign
    t = choices[np.argmax(speed-.03*(choices-start))]
    goal = np.zeros(2)
    goal[j] = -sign
    return float(t),(goal,1-j if along else j)


def use_slant(track):
    """Prefer a diagonal approach when translation is nearly across the spin tangent."""
    j = np.linalg.norm(track.coefficients[1:],axis=0).argmax()
    return track.rate>=13.5 and 0.<abs(track.axis[j])<.5


def slant_search(*args,track,backend):
    """Steer against translation and along the transverse paint motion together."""
    from copy import copy
    eta,(direction,pick) = peak_window(track,args[-1])
    j = np.argmax(abs(direction))
    direction[1-j] = np.sign(track.axis[1-j])
    direction /= np.linalg.norm(direction)
    fitted = copy(track)
    fitted.depth -= track.range_correction
    search = proposals(*args[:-1],eta,backend=backend,track=fitted,rounds=2,count=96,
                       rolling=True,tangent=True,returning=True,turns=0,finish=1.85,
                       position_margin=.005,nominal_weight=4.,revisions_limit=38,
                       cross_goal=(direction,pick))
    for seq,info in search:
        info.update(route='slant',advance_s=args[-1]-eta)
        yield seq,info


def prefer_entry(current,alternative):
    """Require an improvement before replacing a route on the first exposure."""
    if alternative['seconds']<=0 or alternative['angle']>=45.:
        return False
    # If both searches propose the long window, prefer the calibrated range
    # for a comparable cost. Otherwise require half a second of time value.
    same = current['route']=='long' and alternative['route']=='entry_long'
    margin = -.04 if same else .04
    return alternative['cost']+margin < current['cost']+.08*(current['seconds']-alternative['seconds'])


def entry_search(active,*args,track,backend):
    """Compare one calibrated approach before issuing any shared commands."""
    from concurrent.futures import ThreadPoolExecutor
    from copy import copy
    eta,(direction,pick) = peak_window(track,args[-1])
    j = np.argmax(abs(direction))
    alignment = abs(track.axis[j])
    short = alignment>=np.sqrt(.75)
    if short:
        direction[1-j] = np.sign(track.axis[1-j])
        direction /= np.linalg.norm(direction)
    if alignment>np.sqrt(.5):
        eta -= .02
    fitted = copy(track)
    fitted.depth -= track.range_correction
    other = proposals(*args[:-1],eta,backend=backend,track=fitted,rounds=2,count=96,
                      rolling=True,tangent=True,returning=True,turns=0,finish=.55 if short else 1.85,
                      position_margin=.005,nominal_weight=4.,revisions_limit=38,
                      cross_goal=(direction,pick))
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(next,other)
        first = next(active)
        seq,info = future.result()
    route = 'entry_short' if short else 'entry_long'
    info.update(route=route,advance_s=args[-1]-eta)
    if not prefer_entry(first[1],info):
        yield first
        yield from active
        return
    active.close()
    yield seq,info
    for seq,info in other:
        info.update(route=route,advance_s=args[-1]-eta)
        yield seq,info


def peak_search(active,*args,track,backend,original):
    """Compare the existing crossing with short and long steering at peak translation."""
    from concurrent.futures import ThreadPoolExecutor
    eta,goal = peak_window(track,args[-1])
    routes = []
    if active is not None:
        routes.append(('original',original,active))
    for finish in (.55,1.85):
        other = proposals(*args[:-1],eta,backend=backend,track=track,rounds=2,count=96,
                          rolling=True,tangent=True,returning=True,turns=0,finish=finish,
                          position_margin=.005,nominal_weight=4.,revisions_limit=38,cross_goal=goal)
        routes.append(('short' if finish<1. else 'long',eta,other))
    # Every candidate sees the same command prefix. Retain a small time penalty
    # while the initial trajectories are still being refined.
    sent = None
    with ThreadPoolExecutor(max_workers=len(routes)) as pool:
        for tick in range(19):
            futures = [pool.submit(search.send,sent) for _,_,search in routes]
            choices = [job.result() for job in futures]
            winner = min(range(len(routes)),key=lambda i: choices[i][1]['cost']-.075*choices[i][1]['seconds'])
            name,when,search = routes[winner]
            seq,info = choices[winner]
            info.update(route=name,advance_s=args[-1]-when)
            sent = seq[tick]
            yield seq,info
    for seq,info in search:
        info.update(route=name,advance_s=args[-1]-when)
        yield seq,info


def proposals(state,offsets,gap,axis,phase,rate,eta,count=128,backend=None,rounds=1,track=None,
              tangent=False,rolling=False,returning=False,turns=None,prefix=(),center_tip=False,spike_spread=0.,
              near_margin=0.,position_margin=0.,finish=0.,nominal_weight=0.,revisions_limit=18,flank=0.,
              cross_goal=None):
    """Yield one plan per command, keeping the initial forecast and executed prefix fixed."""
    horizon = 11. if cross_goal is not None else 3.4 if finish else 2.
    if rounds<1 or count<8 or not .05<=eta<=horizon:
        raise ValueError('Invalid search size or planning horizon')
    if finish and (not tangent or track is None or getattr(track,'ring',False) or not 0.<finish<eta):
        raise ValueError('A final steering segment requires a fitted solid and a tangent approach')
    R,v,w,m,origin = (np.array(x,copy=True) for x in state)
    delay = return_delay(track,eta) if returning else 0.
    if turns is not None:
        if not returning or track is None or track.rate<=8.5 or turns not in range(6):
            raise ValueError('Explicit turn search requires a fitted fast target and zero to five turns')
        delay = turns*2*np.pi/track.rate
    eta += delay
    max_brake = 100. if cross_goal is not None and eta>7.5 else 55. if delay or cross_goal is not None else 8.
    axis = np.array(axis,copy=True)
    ticks = int(np.ceil((eta+.38)/.05))
    t = STEP*np.arange(ticks*SUBSTEPS)
    if track is None:
        target,cube = forecast(offsets,gap,R,axis,phase,rate,t)
        dx_m,rad = .025,.075
    else:
        axis,phase,rate = track.axis,track.phase,track.rate
        target,cube = track.predict(t)
        dx_m,rad = .009,.02
    at = int(round(eta/STEP))-1
    locked = [np.array(row,copy=True) for row in prefix]
    if len(locked)>=ticks:
        raise ValueError('Command prefix covers the entire search horizon')
    def sequence(params):
        seq = commands(params[:,:6],ticks)
        if finish:
            # Control bank, pitch, yaw and lateral thrust independently near contact.
            seq[:,max(0,round((eta-finish)/.05)):,1:] = params[:,None,6:].clip(-1.,1.)
        if locked:
            seq[:,:len(locked)] = locked
        return seq
    def simulate(params):
        integrate = rollout if backend is None else backend.rollout
        return integrate(R,v,w,m,sequence(params),origin)
    # Estimate the local effect of braking and turning on nose position.
    ring = getattr(track,'ring',False)
    reference = np.array([.5 if ring else 3.5+8.5*delay,0.,0.,0.,0.,0.])
    if cross_goal is not None:
        reference[0] = max(0.,(eta-2.6)*10.)
    steps = np.array([1.,.15,.15,.4,.2,.2])
    if finish:
        reference = np.r_[reference,np.zeros(4)]
        steps = np.r_[steps,.4,.35,.35,.5]
    path,pose = simulate(np.vstack([reference,reference+np.diag(steps)]))
    nose = path[:,at]+.14*pose[:,at,:,0]
    jacobian = (nose[1:]-nose[0]).T
    inverse = np.linalg.pinv(jacobian)
    rng = np.random.default_rng(29517)
    basis = axes(axis)
    # Explore many paths through the same estimated arrival region.
    tangent = tangent and track is not None and at>=6
    if ring:
        planned = phase+rate*(t[at]+rng.uniform(-.04,.12,count))
        radii = rng.uniform(.27,.37,count)
        desired = np.column_stack((rng.uniform(-.10,-.05,count),
                                   radii*np.cos(planned),radii*np.sin(planned)))
        delta = rng.standard_normal((count,6))*.65
    elif tangent:
        # Project the gradient of tangential nose speed into the null space
        # of the position Jacobian so the nose still reaches the desired point.
        prev = path[:,at-6]+.14*pose[:,at-6,:,0]
        speed = (nose-prev)/.05
        across = np.array([-axis[1],axis[0]])
        direction = cross_goal[0] if cross_goal is not None else axis-1.5*flank*across
        velocity = (speed[1:,1:]-speed[0,1:])@direction
        gradient = velocity-inverse@(jacobian@velocity)
        gradient /= max(1.e-8,np.linalg.norm(gradient))
        if cross_goal is not None:
            # Sample in the moving face frame, then turn the nose back across its path.
            pick = cross_goal[1]
            desired = rng.uniform([-.5,-.08,-.08],[-.422,.08,.08],(count,3))
            desired[:,pick+1] = -np.sign(axis[pick])*rng.uniform(.12,.23,count)
            desired = desired@cube[at].T
            delta = rng.standard_normal((count,len(steps)))*1.4+rng.uniform(3.,12.,(count,1))*gradient
        elif flank:
            desired = rng.uniform([-.57,-.12,.13],[-.43,.13,.26],(count,3))
            desired[:,2] *= flank
        else:
            desired = rng.uniform([-.57,.03,-.15],[-.49,.24,.15],(count,3))
        if cross_goal is None:
            desired[:,1:] = desired[:,1:]@np.array([axis,across])
            delta = rng.standard_normal((count,len(steps)))*1.5+rng.uniform(0.,7.,(count,1))*gradient
    else:
        desired = rng.uniform([-.61,-.09,-.09],[-.46,.31,.17],(count,3))
        desired[:,1:] = (desired[:,1:]@basis)[:,::-1]
        delta = rng.standard_normal((count,len(steps)))*.8
    delta += (target[at]+desired-nose[0]-delta@jacobian.T)@inverse.T
    params = reference+delta*steps
    params[:,0] = np.clip(params[:,0],0.,max_brake)
    if tangent or ring:
        # Correct the nonlinear displacement after strong steering and clipping.
        for _ in range(2):
            path,pose = simulate(params)
            diff = target[at]+desired-path[:,at]-.14*pose[:,at,:,0]
            params += (diff@inverse.T)*steps
            params[:,0] = np.clip(params[:,0],0.,max_brake)
    # Reject plans that hit a previous corner under small range and phase
    # perturbations. Misses cost more than any difference in arrival time.
    cases = [(0.,0.,0.),(-dx_m,0.,0.),(dx_m,0.,0.),(0.,-rad,0.),(0.,rad,0.)]
    if rolling:
        cases.extend([(-.004,0.,-.01),(-.004,0.,.01)])
    if spike_spread:
        # A small combined error can put a leading spike in the way even
        # when varying range and phase independently predicts a clear path.
        cases.extend((dx,turn,0.) for dx in (-dx_m,dx_m) for turn in (-spike_spread,spike_spread))
    if near_margin:
        # A nearer rim or spike can block the painted face before the planned touch.
        cases.extend((-near_margin,turn,0.) for turn in (0.,spike_spread or rad,-(spike_spread or rad)))
    cases = [(dx,angle,side*axis[0],side*axis[1]) for dx,angle,side in cases]
    if position_margin:
        # The crossing direction need not lie in the plane of spin.
        for dx in (-position_margin,position_margin):
            for side in (-position_margin,position_margin):
                cases.extend(((dx,0.,side,0.),(dx,0.,0.,side)))
    # All generations share the same geometry, including during revisions.
    scenarios = []
    for dx,angle,dy,dz in cases:
        orientation = cube
        if angle and ring:
            from .cube_outline import ring_rotation
            orientation = ring_rotation(phase+rate*t+angle)
        elif angle:
            orientation = cube_rotation(axis,phase+rate*t+angle)
        scenarios.append((target+[dx,dy,dz],orientation))
    revisions = min(revisions_limit,ticks-1)-len(locked) if rolling else 0
    for generation in range(rounds+revisions):
        if generation:
            # Retain the best paths and refine timing and heading locally.
            elite = params[np.argsort(loss)[:8]]
            params = elite[np.arange(count)%len(elite)]
            noise = rng.standard_normal(params[8:].shape)
            scale = [.24,.03,.03,.14,.06,.06]
            if finish:
                scale.extend([.16,.10,.10,.14])
            perturb = noise*np.array(scale)
            if rolling:
                params[8:] += perturb*1.2/max(1,generation/3)**.65
            else:
                params[8:] += perturb*1.2/generation**.75 if tangent else perturb/generation
            params[:,0] = np.clip(params[:,0],0.,max_brake)
        path,pose = simulate(params)
        loss = np.zeros(count)
        nominal = None
        for scenario,(center,orientation) in enumerate(scenarios):
            contact = first_contact if backend is None else backend.contact
            if returning and backend is not None:
                hit = contact(path,pose,center,orientation,edges=True)
            elif returning:
                from .hull_rollout import clipped_contact
                hit = clipped_contact(path,pose,center,orientation,*contact(path,pose,center,orientation))
            else:
                hit = contact(path,pose,center,orientation)
            tick,error,_ = hit
            if nominal is None:
                nominal = tick,error
                if center_tip:
                    # A grazing pass and a centered impact can both score zero
                    # degrees at a sharp apex. Favor margin on the bow face.
                    rows = np.arange(count)
                    tip = center[tick]-.425*orientation[tick,:,0]
                    local = ((tip-path[rows,tick])[:,None,:]@pose[rows,tick])[:,0]
                    margin = np.max(np.abs(local[:,1:])/[.036,.045],axis=1)
                    loss += len(cases)*.04*np.minimum(margin,2.)**2
            weight = 1.+nominal_weight if scenario==0 else 1.
            loss += weight*((error>180/7)+.4*np.minimum(error/30.,3.)**2+.08*np.where(tick<0,2.,tick*STEP))
        if generation+1>=rounds:
            j = int(loss.argmin())
            chosen = sequence(params[j:j+1])[0]
            locked.append(chosen[len(locked)].copy())
            info = dict(seconds=float((nominal[0][j]+1)*STEP),
                        angle=float(nominal[1][j]),cost=float(loss[j]/(len(cases)+nominal_weight)),params=params[j].tolist())
            if returning:
                info['delay_s'] = delay
                if finish:
                    info['finish_s'] = finish
            sent = yield chosen,info
            if sent is not None:
                locked[-1] = sent.copy()


def finish_cube(*args,track,backend,position_margin):
    """Compare a fast crossing with one braking option after the first command."""
    args = (tuple(np.array(x,copy=True) for x in args[0]),*args[1:])
    options = dict(track=track,backend=backend,rounds=2,rolling=True,tangent=True,
                   returning=True,position_margin=position_margin,finish=.55)
    direct = proposals(*args,**options,turns=0)
    seq,info = next(direct)
    yield seq,info
    if info['cost']<1.:
        yield from direct
        return
    # A high predicted cost includes a miss and a large angular error.
    # Allow more time to change the approach when that error is severe.
    turns = 5 if info['cost']>1.5 else 2
    later = proposals(*args,**options,turns=turns,prefix=seq[:1])
    a,b = next(direct),next(later)
    if b[1]['cost']<a[1]['cost']:
        yield b
        yield from later
    else:
        yield a
        yield from direct


def reconsider_cube(*args,track,backend,position_margin):
    """After 250 ms, allow one more revolution on uncertain direct approaches."""
    args = (tuple(np.array(x,copy=True) for x in args[0]),*args[1:])
    first = finish_cube(*args,track=track,backend=backend,position_margin=position_margin)
    for _ in range(5):
        seq,info = next(first)
        yield seq,info
    if info['delay_s'] or info['cost']<.9:
        yield from first
        return
    # When already accelerating the bow may skim a corner. Keep the full
    # position envelope in that case, even for an apparent nominal hit.
    braking = seq[4,0]<0.
    yield from proposals(*args,track=track,backend=backend,rounds=2,rolling=True,tangent=True,
                         returning=True,turns=1,prefix=seq[:5],finish=.85,revisions_limit=25,
                         position_margin=position_margin*.5 if braking else position_margin,
                         nominal_weight=6. if braking else 0.)


def compare_turns(*args,track,backend,position_margin):
    """Probe one more arrival window per tick while risk remains high."""
    args = (tuple(np.array(x,copy=True) for x in args[0]),*args[1:])
    active = reconsider_cube(*args,track=track,backend=backend,position_margin=position_margin)
    for _ in range(5):
        seq,info = next(active)
        yield seq,info
    if not info['delay_s'] and info['cost']<.9:
        yield from active
        return
    # A two-turn plan is already one of the early braking choices.
    order = (4,3,2) if info['delay_s'] else (2,3,2,4)
    for tick,turns in enumerate(order,5):
        keep = next(active)
        if keep[1]['cost']<.6:
            yield keep
            break
        # A repeated window may become easier to reach as braking settles.
        other = proposals(*args,track=track,backend=backend,rounds=2,rolling=True,tangent=True,
                          returning=True,turns=turns,prefix=seq[:tick],finish=.85,revisions_limit=25,
                          position_margin=position_margin*.5,nominal_weight=6.)
        trial = next(other)
        if trial[1]['cost']<keep[1]['cost']:
            active,keep = other,trial
        seq,info = keep
        yield keep
    yield from active


def retry_cube(*args,track,backend,tangent=False,refine=False,position_margin=0.,probe=False):
    """Keep a promising immediate crossing. Otherwise brake for one extra turn."""
    # IMU velocity and origin are updated in place between yields.
    args = (tuple(np.array(x,copy=True) for x in args[0]),*args[1:])
    options = dict(track=track,backend=backend,rounds=2,rolling=True,position_margin=position_margin)
    direct = proposals(*args,**options,tangent=tangent)
    seq,info = next(direct)
    yield seq,info
    if info['angle']<=180/7 or info['cost']<1.:
        yield from direct
        return
    # Early candidates can be poor before the steering search converges.
    # Give it another quarter second while still committing one action per tick.
    locked = 1
    if refine:
        for step in range(5):
            seq,info = next(direct)
            if probe and step==0 and info['angle']>180/7 and info['cost']>=1.:
                # A few more immediate commands can make braking infeasible.
                # Compare both windows after the same first motor command.
                later = proposals(*args,**options,returning=True,turns=1,prefix=seq[:1])
                alt,other = next(later)
                if other['angle']<=180/7 and other['cost']<info['cost']:
                    yield alt,other
                    yield from later
                    return
            locked += 1
            yield seq,info
        if info['angle']<=180/7 or info['cost']<1.:
            yield from direct
            return
    yield from proposals(*args,**options,returning=True,turns=1,prefix=seq[:locked])


def compete(state,offsets,gap,axis,phase,rate,eta,*,track,backend,policy=None):
    """Compare later windows while all candidates obey the same executed prefix."""
    args = tuple(np.array(x,copy=True) for x in state),offsets,gap,axis,phase,rate,eta
    options = dict(track=track,backend=backend,rounds=2,tangent=True,rolling=True,returning=True)
    primary = proposals(*args,**options)
    seq,info = next(primary)
    yield seq,info
    if track is None or track.rate<=9.5 or info['cost']<.8 or len(seq)<19:
        yield from primary
        return
    period = 2*np.pi/track.rate
    initial = round(info['delay_s']/period)
    order = [initial+1,initial-1,1,3,5]
    if policy is not None:
        order.insert(0,policy.choose(args[0],track,eta))
    choices = [k for k in dict.fromkeys(order) if 0<=k<=5 and k!=initial]
    active = [primary]
    for j in range(1,min(19,len(seq))):
        candidates = []
        for branch in active:
            update = branch.send(seq[j-1])
            candidates.append(update)
        if j<=2 and choices:
            extra = proposals(*args,**options,turns=choices.pop(0),prefix=seq[:j])
            active.append(extra)
            candidates.append(next(extra))
        best = min(range(len(active)),key=lambda k:candidates[k][1]['cost'])
        seq,info = candidates[best]
        yield seq,info
        if j>=6:
            active = [active[best]]
