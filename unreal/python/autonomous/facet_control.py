"""Track faceted objects without assuming the outline is a circle."""
import math
import numpy as np
import torch
from torch.nn import functional as F
from .facets import FacetReader
from .face_speed import EntrySpeed
from .facet_memory import FaceTrack
from .launch_error import TICKS as RECHECK_TICKS, correction, observation
from .paint import RADIUS
from .shape_intercept import ShapePace, ShapeMotion
from .surface_reader import basis, load_reader
from .ring_rate import CircularFit
from .spin_trial import RUNS
from .policy import DT
from .benchmark import fingerprint

DEFAULT_READER = RUNS/'facets-2/reader.pt'
MARGIN_ARMS = ('margin','pole','paint_lead','inbound','carry')
END_RATES = {'follow_through':.95,'cut_back':-1.15}
FEEDBACK_ARMS = ('hull_update','hull_guarded')
FAST_HULL_ARMS = ('hull_fast','hull_fast2','hull_return','hull_windows','hull_history','hull_pose','hull_ranked',*FEEDBACK_ARMS)
HULL_ARMS = ('hull_plan','hull_refine','hull_outline','hull_tangent','hull_rolling','hull_calibrated',*FAST_HULL_ARMS)
CLEARANCE_ARMS = ('rim_entry','joint','landing','corner','return_arc','flight',*HULL_ARMS)
ARC_ARMS = ('arc_cube','arc_sr','arc_early','first_touch','paint_detail','late_turn','wide_arc','wide_dash',
            'bevel','arc_38','velocity_arc','rate_arc','radial_entry',*CLEARANCE_ARMS,'deadline','deadline_wait',*END_RATES)
ENTRY_ARMS = ('entry','tangent_cube','sweep','aligned','edge',*ARC_ARMS)
REVISE_ARMS = ('revise','calibrated','follow','retry','relock','finish_pass','diagonal','retime',
               'continuity','horizon','drift','tangent','glimpse','rapid','wide_rapid','wide_lead',*ENTRY_ARMS)
RIM_ARMS = ('rim','student_speed',*REVISE_ARMS)
SLOW_ARMS = ('stage','close','standoff','relay','reacquire',*RIM_ARMS,'surge',*MARGIN_ARMS)
MEMORY_ARMS = ('memory_split','memory_single','memory_collect','memory_recovery',
               'memory_relative','memory_servo','clock_guided','clock_actor','clock_early','clock_turn',
               'clock_motor','clock_limited','clock_risk')
SURFACE_ARMS = ('solid_contact','surface_plan','surface_sync','spike_margin','surface_quick','surface_turn',
                'surface_memory','surface_fit','surface_dense','surface_clearance','surface_patient','surface_axes',
                'surface_sparse','surface_rapid','surface_finish','surface_reconsider','surface_windows','surface_pairs',
                'surface_early','surface_flank','surface_stride','surface_cadence','surface_restart','surface_cross',
                'surface_diagonal','surface_duel','surface_peak','surface_range','surface_polish','surface_burst',
                'surface_slant','surface_entry','surface_inverse')
VARIANTS = (*SLOW_ARMS,*MEMORY_ARMS,*SURFACE_ARMS,
            'facets','stereo','fused','corner','through','spikes','confirm',
            'terminal','repeat_arc','polar','selective','hybrid','continuous','trim','depth',
            'anchored','sustained','profile','clearance','guided','neural','swept','locked','advance','lateral','fast_cube')
SPEED_MODELS = {arm:RUNS/'face-speed-2/model.pt' for arm in ('swept','locked','advance','lateral','fast_cube',*SLOW_ARMS)}
SPEED_MODELS['neural'] = RUNS/'face-speed-1/model.pt'
SPEED_MODELS['rapid'] = RUNS/'face-speed-rapid-1/model.pt'
SPEED_MODELS['wide_rapid'] = RUNS/'face-speed-wide-rapid-1/model.pt'
SPEED_MODELS['wide_lead'] = SPEED_MODELS['wide_rapid']
POLAR_READER = RUNS/'polar-1/reader.pt'


def velocity_advance(crossing,axis,rate=0.):
    """Reserve more time to accelerate if already moving along the paint path."""
    along = 0. if crossing is None else crossing[1].numpy()[::-1]@axis
    base = .038*float(np.clip((along-.04)/.08,0.,1.))
    # Test whether a faster sweep needs earlier acceleration even when
    # the hull enters the approach with little transverse speed.
    return base+(.075-base)*float(np.clip((rate-6.4)/.5,0.,1.))


def finish_modes(shape,rate):
    """Choose thrust and a second look from the visual class and estimated rad/s."""
    spiky, cube, octahedron = 1, 2, 3
    thrust = shape in (cube,octahedron) or (shape==spiky and rate>1.5)
    confirm = shape!=octahedron and (shape!=cube or rate>.8)
    return thrust,confirm


def cylinder_lead(crossing,eta):
    """Reserve travel for a partial outline on a lateral crossing."""
    if crossing is None or eta>=1.35:
        return 0.
    vertical,lateral = crossing[0].std(dim=1)
    if lateral>max(.08,2*vertical):
        return .12*min(1.,(1.35-eta)/.5)
    return 0.


def vertex_delay(rate):
    """Extra approach time when the rotating corner can reach the nose."""
    excess = (math.sqrt(3.)-1.)*RADIUS
    return min(.14,max(0.,excess/1.15-.75/max(.1,rate)))


def approach_speed(gap, eta, closing, lag, bias):
    """Reserve enough distance to cross an approaching corner at speed."""
    # Integrate a first-order motor response to two constant commands.
    # For a fast turn the corner can project 18 cm beyond the front face.
    # Crawling along the final stretch risks touching it a quarter turn early.
    finish = min(.65, eta)
    final = finish + lag*math.expm1(-finish/lag)
    carry = -lag*math.expm1(-eta/lag)
    cruise = eta-carry-final
    target = 1.32
    if cruise>.16:
        return float(np.clip((gap-closing*carry-target*final)/cruise+bias,.05,1.54))
    remaining = (gap-closing*carry)/max(.015,eta-carry)
    return float(np.clip(remaining+bias, .93 if eta<.32 else .6, 1.55))

_axis = torch.linspace(-1.95,1.95,32)
_grid = torch.stack(torch.meshgrid(_axis,_axis,indexing='xy'),-1)


def proposal(image):
    field = image[32:224,32:224]
    gradient = abs(np.diff(field,axis=0)[:,:-1])+abs(np.diff(field,axis=1)[:-1,:])
    y,x = np.where(gradient>9)
    if len(x)<32:
        return None
    a,b = np.percentile(x,[1,99])
    c,d = np.percentile(y,[1,99])
    if min(a,c,190-b,190-d)<1 or min(b-a,d-c)<6:
        return None
    return (32.5+(a+b)/2,32.5+(c+d)/2,(b-a+d-c)/4)


def stereo_radius(pair, box, baseline):
    """Fit a subpixel horizontal displacement on the rectified target."""
    x,y,r = map(round,box)
    span = min(r+3,x,y,255-x,255-y)
    limit = min(span, max(4,round(.3*r)+2))
    if limit<2 or baseline<=0:
        return None
    left,right = pair[:,y-span:y+span+1,x-span:x+span+1]
    scores = np.array([np.mean((left[:,limit:]-right[:,limit-i:left.shape[1]-i])**2)
                       for i in range(limit+1)])
    j = int(scores.argmin())
    if j==0 or j==limit:
        return None
    a,b,c = scores[j-1:j+2]
    curvature = a+c-2*b
    if curvature<1.:
        return None
    size = (j+.5*(a-c)/curvature)*RADIUS/baseline
    return size if .45*r<size<1.9*r else None


def measure(net, image, box, stereo=None):
    u,v,r = box
    center = image.new_tensor([u,v])
    radii = (image.new_tensor([.77,1.,1.23])*r if stereo is None else
             image.new_tensor([.81,.96,1.11])*stereo)
    xy = _grid[None]*radii[:,None,None,None]+center
    patches = F.grid_sample(image.expand(3,1,-1,-1),(xy-127.5)/128.,align_corners=False)
    shapes, offsets, confidence, normal = net(patches)
    if stereo is not None:
        pixel = center+(offsets[:,:2]*radii[:,None]).median(0).values
        size = (radii*offsets[:,2].exp()).median()
        return (shapes.softmax(1).mean(0), (*pixel.tolist(),float(size)),
                float(confidence.median()), normal.mean(0).numpy())
    # Prefer the crop whose predicted scale and centering are closest
    # to the training distribution. Do not select for visible paint.
    costs = offsets[:,2].abs()+.25*offsets[:,:2].norm(dim=1)
    index = int(costs.argmin())
    pixel = center+offsets[index,:2]*radii[index]
    size = radii[index]*offsets[index,2].exp()
    return shapes[index].softmax(0), (*pixel.tolist(), float(size)), float(confidence[index,0]), normal[index].numpy()


def inbound_glimpse(memory):
    """Is a near-front patch approaching the center after a long blind wait?"""
    if memory.rate or memory.tick*DT<10. or len(memory.history)<4:
        return False
    first,*_,last = list(memory.history)[-4:]
    if last[0]!=memory.tick or last[0]-first[0]!=3 or last[1]>-.94:
        return False
    displacement = np.subtract(last[2:],first[2:])
    speed = np.linalg.norm(displacement)/(3*DT)
    return .12<speed<.55 and np.dot(displacement,last[2:])<-.003


def diagonal_path(crossing,gap,eta):
    """Length of the approach to the forecast center, compensating lateral drift."""
    if crossing is None:
        return float(gap)
    offsets,velocity,_,_ = crossing
    h = min(6.,max(0.,float(eta)*2))
    i = min(5,int(h))
    displacement = offsets[:,i].lerp(offsets[:,i+1],h-i)-.16*velocity
    return math.hypot(float(gap)+.15,float(displacement.norm()))-.15


class FacetPace(ShapePace):
    finish = False
    coast = False
    include_spikes = False
    confirm_turn = False
    terminal = False
    selective = False
    bridge = False
    trim = False
    depth_hold = False
    anchor_cube = False
    sustained = False
    profile = False
    clearance = False
    guided = False
    speed_model = None
    crossing_model = None
    error_model = None
    revise_tick = 0
    transverse = None
    lock_turn = False
    committed = None
    advance = 0.
    lateral = False
    fast_cube = False
    slow_arm = None
    crossing_time = None
    crossing_lead = 0.
    diagonal = False
    drift = False
    tangent = False
    glimpse = False
    entry_weight = None
    tangent_cube = False
    sweep = False
    aligned = False
    edge = False
    arc_cube = False
    arc_early = False
    first_touch = False

    def defer_crossing(self,m,span,late_angle):
        """Test a slow approach only when there is time for another turn."""
        if self.slow_arm in ('inbound','carry'):
            # Keep a reachable first opportunity. A cube corner or spike
            # can arrive before the intended patch on a late approach.
            return self.initial_shape in (1,2) and late_angle>.07
        if span<1.:
            return True
        if self.slow_arm in ('pole','paint_lead') and self.initial_shape==1 and late_angle>.07:
            samples = sum((m.tick-row[0])*DT<=1.5 for row in m.history)
            return samples<20
        return False

    def slow_request(self,drive,trace):
        """Wait within one short swim of the face, then hold the crossing date.

        Use either a recent visible arc or a low-uncertainty fit spanning
        most of a turn. Do not require another revolution when the remaining
        time only allows a direct approach. All times below are seconds.
        """
        m = drive.memory
        now = drive.elapsed-DT
        v = trace['closing']
        close = self.slow_arm=='close' or (self.slow_arm=='standoff' and self.initial_shape==1)
        if ((self.drift or self.glimpse) and self.initial_shape==2 and self.crossing_time is None
                and 1.<self.gap<2. and inbound_glimpse(m)):
            # A full rate fit can arrive after the face has passed. Commit
            # to the earliest short approach while the mark is still inbound.
            self.crossing_time = float(now+self.gap/1.3+.2)
            self.revise_tick = 0
            self.crossing_lead = 0.
            self.transverse = None
        if self.crossing_time is None:
            if not m.rate or m.rate>1.15 or self.gap>3.3:
                return None
            age = (m.tick-m.last)*DT
            span = (m.history[-1][0]-m.history[0][0])*DT if m.history else 0.
            angle = math.atan2(m.phase[1],m.phase[0])
            eta = -angle/m.rate
            earliest = float(self.gap)/1.26+.22*max(0.,1.-float(v)/1.26)
            # Allow a slightly late approach within the central 0.22 rad.
            if eta < earliest-.22/m.rate:
                eta += math.tau/m.rate
            reliable = (age<.35 and span>.45) or (span*m.rate>4. and m.sigma(1.)<.42)
            if self.slow_arm in ('continuity','horizon') and m.rate<.45 and span*m.rate>5.5 and len(m.history)>=50:
                # The process-noise term grows cubically through a blackout.
                # A repeated pass can still constrain a constant spin.
                t = age+max(0.,eta)
                variance = m.cov[0,0]+2*t*m.cov[0,1]+t*t*m.cov[1,1]
                reliable |= variance<.2**2 and t*m.rate<math.tau
            if (self.slow_arm in MARGIN_ARMS and v<.3
                    and drive.remaining>earliest+math.tau/m.rate+1.):
                reliable = reliable and not self.defer_crossing(m,span,(earliest-eta)*m.rate)
            diagonal = False
            if self.slow_arm=='diagonal' and 0.<eta<3. and m.rate<.55:
                distance = diagonal_path(self.crossing,self.gap,eta)
                if distance-self.gap>.5:
                    # Start while a long observed arc still predicts the next
                    # return. A fresh glimpse may come too late to accelerate.
                    travel = distance/1.31+.22*max(0.,1.-float(v)/1.31)
                    diagonal = eta<=travel+.45 and (reliable or
                        (span>=3. and len(m.history)>=45 and m.sigma(eta)<1.1))
            if (diagonal or (reliable and eta<=max(1.85,earliest+.3))) and eta<drive.remaining:
                self.diagonal = diagonal
                self.crossing_time = float(now+max(eta,earliest))
                if self.slow_arm in REVISE_ARMS:
                    self.revise_tick = 0
                    self.transverse = None
                    self.crossing_lead = 0.
                if self.slow_arm in MARGIN_ARMS:
                    # Convert angular uncertainty at the chosen crossing to
                    # seconds. Freeze the allowance through reacquisition.
                    spread = m.sigma(max(eta,earliest))/m.rate
                    self.crossing_lead = min(.25,max(0.,spread-.17))
            elif drive.remaining>self.gap+2.:
                drive.holding = True
                drive.arrival = None
                drive.feedback = 0.
                trace.update(holding=True,phase_time=eta,mode_sync='stage')
                reserve = 1.18 if close else 1.48
                return float(np.clip(.88*(self.gap-reserve)-.2*v,-.17,1.1))
            else:
                return None
        eta = float(self.crossing_time-now)
        if (self.slow_arm=='finish_pass' or self.diagonal) and eta<.75 and self.gap>.03 and eta> -1.3:
            # Keep aiming at the moving center when body rotation has
            # consumed the expected forward motion. Preserve forward thrust.
            drive.arrival = now+max(eta,min(.9,self.gap/max(.75,float(v))))
            drive.holding = False
            trace.update(holding=False,phase_time=eta,mode_sync='cross')
            return 1.4
        if eta<-.45:
            self.crossing_time = None
            self.transverse = None
            return None
        drive.arrival = self.crossing_time
        drive.holding = False
        trace.update(holding=False,phase_time=eta,mode_sync='cross')
        if self.slow_arm in REVISE_ARMS:
            extended = self.slow_arm in ('follow','retry','relock','finish_pass','diagonal','retime','horizon')
            retry = extended and self.transverse is None and self.revise_tick==14
            if (self.revise_tick==RECHECK_TICKS or retry) and eta>.55:
                x = observation(trace)
                if (self.slow_arm in ('retry','diagonal') and x and .78<x[0]<1.4 and x[1]>.85
                        and self.gap>1. and not getattr(self,'retried',False)
                        and drive.remaining>math.tau/x[1]+eta+2.):
                    self.retried = True
                    self.crossing_time = None
                    drive.arrival = None
                    drive.holding = True
                    drive.feedback = 0.
                    trace.update(holding=True,mode_sync='retry')
                    return -.17
                shift,self.crossing_lead = correction(x,self.error_model,extended)
                if self.slow_arm in ('retime','horizon') and shift and x[0]>.5:
                    shift = min(.34,.225+.32*(x[0]-.5))
                    self.crossing_lead = min(.34,.22+.32*(x[0]-.5))
                    if self.initial_shape==2:
                        shift = min(.51 if self.slow_arm=='horizon' else .43,.54*x[0]+.045)
                if shift:
                    self.transverse = shift*m.axis[::-1].copy()
            if (self.slow_arm in ('retime','horizon') and self.transverse is None
                    and .45<eta<.8 and self.revise_tick>14):
                # A new glimpse can change phase after the launch checks.
                # Only move the deadline if there is still room to respond.
                x = observation(trace)
                threshold = .07 if self.initial_shape==2 and x and x[0]<0 else .12
                if x and .7<x[1]<=1.15 and threshold<abs(x[0])<.6 and x[3]<.2:
                    self.crossing_lead = float(np.clip(.6*x[0]/x[1],-.16,.16))
                    self.transverse = .34*x[0]*m.axis[::-1].copy()
                    if self.slow_arm=='horizon' and self.initial_shape==2 and x[0]<0:
                        self.transverse = max(-.16,1.65*x[0])*m.axis[::-1].copy()
            self.revise_tick += 1
            trace['shift_m'] = float(np.linalg.norm(self.transverse)) if self.transverse is not None else 0.
            trace['crossing_lead'] = self.crossing_lead
            eta -= self.crossing_lead
        if self.diagonal:
            distance = diagonal_path(self.crossing,self.gap,eta)
            return approach_speed(distance,eta,float(self.speed),.2+DT*trace['delay_ticks'],0.)
        if self.slow_arm=='diagonal' and getattr(self,'retried',False):
            eta -= .12
        if self.crossing_model is not None:
            return self.crossing_model(self.gap,eta,trace)
        if close:
            eta -= .14
        if self.slow_arm=='surge':
            # Account for the slower forward response when turning toward
            # a crossing. Keep steering tied to the original forecast.
            eta -= .25
        if self.slow_arm in MARGIN_ARMS:
            trace['crossing_lead'] = self.crossing_lead
            eta -= self.crossing_lead
        if eta<=.3:
            return 1.25
        return approach_speed(self.gap,eta,v,.2+DT*trace['delay_ticks'],drive.feedback)

    def use_speed_model(self,rate):
        if self.speed_model is None or self.initial_shape!=2:
            return False
        if self.fast_cube:
            return self.committed is not None or rate>math.pi
        return rate>2.

    def anchor_depth(self,rate):
        if self.guided and rate<=2.:
            return False
        return ((self.depth_hold and self.initial_shape==4) or
                (self.anchor_cube and self.initial_shape==2))

    def travel_allowance(self,rate,eta):
        lead = .08*min(1.,max(0.,(1.35-eta)/.5))
        if self.anchor_cube and self.initial_shape==2 and self.anchor_depth(rate):
            return 0.
        if self.profile and self.initial_shape in (1,3):
            # Tips project ahead of the nominal face. A full corner
            # allowance can bring contact a sector early.
            threshold = 3.5 if self.guided and self.initial_shape==3 else 1.5
            if rate>threshold:
                lead *= .5
        return lead

    def request(self, original):
        speed, record = super().request(original)
        if (self.slow_arm in (*RIM_ARMS,'carry') and self.ring_drive and self.surface.ring
                and 0.<self.gap<1.1):
            # A late brake makes the moving tube cross the nose before
            # contact. Preserve the approach speed through the final meter.
            return speed.clamp_min(1.2),record
        if not self.finish or not self.faceted or self.correction is None:
            return speed, record
        drive = self.correction
        trace = drive.trace[-1]
        rate = drive.memory.rate or 0.
        if self.slow_arm and isinstance(drive.memory,FaceTrack):
            target = self.slow_request(drive,trace)
            if target is not None:
                drive.last_speed = target
                return speed.new_tensor(target),record
        if self.selective:
            # Five early stereo votes, frozen before the outline fills the eye.
            self.terminal,self.confirm_turn = finish_modes(self.initial_shape,rate)
            self.coast = self.terminal
        if self.confirm_turn and isinstance(drive.memory, FaceTrack):
            m = drive.memory
            # With only a single partial arc, a small rate bias can
            # move the arrival by half a second. Wait at a visible range
            # if the schedule can afford another revolution.
            if (m.rate and m.history and m.rate>.34 and self.gap>.65 and
                    (m.history[-1][0]-m.history[0][0])*DT < .65*math.tau/m.rate
                    and drive.remaining > self.gap+math.tau/m.rate+3.):
                drive.arrival = None
                drive.feedback = 0.
                drive.holding = True
                drive.last_speed = float(np.clip(.82*(self.gap-1.95)-.25*trace['closing'],-.16,1.1))
                trace.update(holding=True,mode_sync='confirm')
                return speed.new_tensor(drive.last_speed),record
        if self.lock_turn and self.committed is not None:
            remaining = self.committed-drive.elapsed+DT
            if remaining<-.2:
                self.committed = None
                self.entry_weight = None
                self.frozen_advance = None
            else:
                drive.arrival = self.committed
                drive.holding = False
                trace.update(holding=False,phase_time=remaining)
                if getattr(self,'skipped_turn',False) and remaining>1.30:
                    return self.wait_for_turn(trace,drive,speed,record)
        if self.terminal and drive.arrival is not None and not drive.holding:
            eta = drive.arrival-drive.elapsed+DT
            if (self.use_speed_model(rate)
                    and -.2<eta<=1.30 and self.gap<1.85):
                side = float(np.max(np.abs(drive.memory.axis)))
                if self.lock_turn:
                    self.committed = drive.arrival
                if (getattr(self,'landing_model',None) is not None and self.landing_shift is None
                        and self.crossing is not None and rate>5.4 and self.initial_shape==2):
                    from .landing import inputs,adjustment
                    obs = inputs(self.crossing,drive.memory.axis,eta,rate)
                    forecast = self.landing_model(obs)
                    self.landing_shift = adjustment(forecast,drive.memory.axis)
                    if getattr(self,'corner',False):
                        from .landing import corner_gap,corner_advance
                        gap = corner_gap(forecast,drive.memory.axis,rate)
                        w = self.speed_model.weight(rate,float(trace['closing']))
                        w = self.speed_model.limit(w,self.crossing[0])
                        self.corner_seconds = corner_advance(gap,w)
                        trace.update(corner_gap_m=gap,corner_advance_s=self.corner_seconds)
                        self.landing_shift *= 0.
                    trace.update(landing_inputs=obs.tolist(),landing_m=float(forecast[0]),
                                 landing_shift=self.landing_shift.tolist())
                if getattr(self,'flight_model',None) is not None:
                    self.landing_shift = None
                    if self.crossing is not None and rate>5.4 and .2<=eta<=1.1:
                        from .flight import features,correction
                        obs = features(self.crossing,drive.memory.axis,eta,self.gap)
                        point = self.flight_model(obs)
                        self.landing_shift = correction(point,drive.memory.axis,eta)
                        trace.update(flight_inputs=obs.tolist(),flight_point=point.tolist(),
                                     flight_shift=self.landing_shift.tolist())
                advance = self.advance
                if rate>5.4:
                    advance += getattr(self,'dash_advance',0.)
                if self.first_touch and rate>5.4:
                    # The training trajectory already includes the lateral shift.
                    advance = 0.
                elif self.edge or self.arc_cube:
                    # Leave the fish farther from the cube when the corner
                    # swings by. Keep the original steering deadline.
                    delay = .025 if self.arc_cube else .04
                    if self.arc_early:
                        delay -= DT/3
                    if getattr(self,'rim_entry',False):
                        # Recover up to six degrees of sweep at high rates.
                        delay -= min(1.,max(0.,(rate-5.8)/.5))*math.radians(6.)/max(1.,rate)
                    if getattr(self,'advance_38',False):
                        delay -= .038
                    if (getattr(self,'deadline_model',None) is not None and rate>5.4
                            and (self.frozen_advance is not None or
                                 (trace.get('phase_time') is not None and trace.get('sigma') is not None))):
                        if self.frozen_advance is None:
                            from .deadline_policy import inputs
                            obs = inputs(trace,drive.memory,self.bearing_yaw,self.yaw_rate)
                            choice,risk,angle,offset = self.deadline_model(obs)
                            self.frozen_advance = choice
                            trace.update(deadline_inputs=obs,corner_risk=risk,clear_angle=angle,
                                         predicted_seconds=eta+offset)
                            if (self.allow_skip and not self.skipped_turn and
                                    risk>.6 and self.gap>1. and drive.remaining>eta+math.tau/rate+1.):
                                self.skipped_turn = True
                                self.committed += math.tau/rate
                                self.frozen_advance = None
                                drive.arrival = self.committed
                                trace['phase_time'] = eta+math.tau/rate
                                return self.wait_for_turn(trace,drive,speed,record)
                        delay -= self.frozen_advance
                        trace['deadline_advance'] = self.frozen_advance
                    if getattr(self,'velocity_arc',False):
                        if self.frozen_advance is None:
                            self.frozen_advance = velocity_advance(
                                self.crossing,drive.memory.axis,rate if self.rate_arc else 0.)
                        delay -= self.frozen_advance
                    advance -= delay*min(1.,max(0.,(rate-5.4)/.65))
                    if getattr(self,'joint',False) and self.initial_shape==2 and rate>5.:
                        advance += .035
                    if getattr(self,'corner',False) and rate>5.4:
                        advance += self.corner_seconds
                features = speed.new_tensor([self.gap,max(0.,eta-advance),trace['closing'],rate,side])
                if isinstance(self.speed_model,EntrySpeed):
                    if self.first_touch:
                        self.entry_weight = float(rate>5.4)
                    elif self.entry_weight is None:
                        self.entry_weight = self.speed_model.weight(rate,float(trace['closing']))
                        if self.tangent_cube:
                            self.entry_weight = min(.6,self.entry_weight)
                        if (self.sweep or self.aligned) and self.crossing is not None:
                            # Nearly axial arrivals need headroom against a
                            # leading corner. Oblique approaches lose speed.
                            self.entry_weight = self.speed_model.limit(self.entry_weight,self.crossing[0])
                    request = self.speed_model(*features.unbind(),weight=self.entry_weight)
                    trace['first_touch_weight' if self.first_touch else 'rapid_weight'] = self.entry_weight
                else:
                    request = self.speed_model(*features.unbind())
                drive.last_speed = float(request)
                trace['mode_sync'] = 'neural'
                return request,record
            if -.25<eta<1.35 and self.gap<1.85:
                # The estimated gap contracts too fast as a corner fills
                # the image. Keep thrust through the scheduled contact.
                closing = trace['closing']
                lag = .20 + DT*trace['delay_ticks']
                lead = self.travel_allowance(rate,eta)
                if self.clearance and self.initial_shape==2:
                    eta += vertex_delay(rate)
                request = approach_speed(self.gap+lead,max(eta,.04),closing,lag,drive.feedback)
                if eta<.32:
                    request = max(1.15,request)
                drive.last_speed = request
                trace['mode_sync'] = 'terminal'
                return speed.new_tensor(request),record
        eta = trace['phase_time']
        if self.coast and drive.arrival is not None:
            left = drive.arrival-drive.elapsed
            if -.18<left<.22 and self.gap<.24 and trace['closing']>.2:
                # Keep moving through the predicted crossing. A small
                # sideways error moves first touch behind the pointed tip.
                speed = speed.clamp_min(1.1)
                drive.last_speed = float(speed)
                trace['mode_sync'] = 'through'
                return speed,record
        if (drive.memory.rate and drive.memory.rate>1.5 and eta is not None and
                .025<eta<4. and not drive.holding and trace['mode_sync']=='synchronize'):
            lag = .20 + DT*trace['delay_ticks']
            gap = self.gap
            if self.trim and self.initial_shape==4:
                gap += cylinder_lead(self.crossing,eta)
            if (self.drift or self.tangent) and self.initial_shape==4 and drive.memory.rate>4.:
                eta += (.025 if self.tangent else .055)*min(1.,max(0.,(1.25-eta)/.35))
            speed = speed.new_tensor(approach_speed(gap,eta,trace['closing'],lag,drive.feedback))
            drive.last_speed = float(speed)
            trace['mode_sync'] = 'corner'
        return speed,record

    def wait_for_turn(self,trace,drive,speed,record):
        # Keep the next pass in view and brake before the hull reaches the rim.
        request = float(np.clip(.9*(self.gap-1.28)-.28*trace['closing'],-.22,.5))
        drive.last_speed = request
        trace.update(mode_sync='skip_turn',holding=True)
        return speed.new_tensor(request),record

    def __init__(self, clock, optics, reader, net, stereo, fused):
        super().__init__(clock,optics,reader)
        self.net = net
        self.stereo = stereo
        self.fused = fused
        self.faceted = None
        self.probabilities = torch.zeros(6)
        self.samples = 0
        self.vector = None

    outline = None
    detail = None

    def observe(self,eyes,*args,**kwargs):
        if self.outline is not None or self.detail is not None:
            self.raw_pair = np.asarray(eyes)
        return super().observe(eyes,*args,**kwargs)

    def locate(self,rectified,pose,image):
        if self.faceted is False or self.ring_drive:
            result = super().locate(rectified,pose,image)
            if (self.slow_arm=='relay' and self.decided and not self.ring_drive
                    and self.samples==5 and self.probabilities[5]>4.5):
                # A dark tube can give a unanimous stereo vote even when
                # the smaller monocular crop does not identify the hole.
                from .surface_reader import SurfaceTrack,TORUS
                self.surface = SurfaceTrack(self.reader)
                self.surface.rows.extend([(0.,0.,0.,0.)]*(self.frames-1))
                self.surface.votes[TORUS] = self.frames
                self.surface.shape = TORUS
                self.ring_drive = True
                self.correction = None
            return result
        hint = proposal(image)
        if self.outline is not None and hint is not None:
            right = proposal(rectified[0,1].numpy())
            if right is not None:
                hint = self.outline.update(self.raw_pair,(hint,right))[0]
        if hint is not None:
            size = stereo_radius(rectified[0].numpy(),hint,2*self.optics.half_baseline_m) if self.stereo else None
            probs,box,conf,normal = measure(self.net,rectified[0,0],hint,size)
            self.probabilities += probs
            self.samples += 1
            start = 1 if self.include_spikes else 2
            if self.samples==5:
                self.initial_shape = self.probabilities.argmax().item()
                self.faceted = float(self.probabilities[start:5].sum())>2.5
                if self.slow_arm in ('reacquire',*RIM_ARMS,'surge',*MARGIN_ARMS) and self.probabilities[5]>4.5 and self.box is None:
                    # A poor initial range can veto every silhouette. Seed
                    # the ordinary outline tracker with the observed rim.
                    self.box = hint
                    self.gap = self.distance(hint)
                if self.faceted and self.fused:
                    self.correction.memory = FaceTrack()
                    self.correction.memory.burst = self.initial_shape==2 and getattr(self,'burst',False)
                    self.correction.memory.fast = (getattr(self,'rapid_surfaces',False) or
                        (getattr(self,'fast_tracker',False) and self.initial_shape==2))
                    self.correction.memory.continuity = (self.slow_arm=='continuity' or
                        (self.slow_arm=='horizon' and self.initial_shape==3))
                    self.correction.memory.bridge = self.bridge
                    self.correction.memory.long_arc = self.slow_arm in ('retry','relock','finish_pass','diagonal')
                    self.correction.memory.relock = self.slow_arm in ('relock','finish_pass','diagonal')
                    self.correction.memory.sustained = self.sustained and (
                        not self.guided or self.initial_shape==3)
            use = self.faceted if self.faceted is not None else float(probs[start:5].sum())>.5
            if use:
                self.frames += 1
                u,v,r = box
                self.vector = None
                paired = (getattr(self,'pair_glimpses',False) and getattr(self,'initial_shape',None)==3
                          and isinstance(self.correction.memory,FaceTrack)
                          and self.correction.memory.expect_neighbor())
                if conf>(-2. if paired else 1.) and normal[0]>.72 and np.linalg.norm(normal)>.65:
                    self.vector = normal/np.linalg.norm(normal)
                # Convert projected center and nominal scale to the
                # equivalent sphere outline expected by the pursuit head.
                ratio = r/self.focal
                factor = 1./max(.5,1.-ratio**2)
                self.center = box
                box = (127.5+(u-127.5)*factor,127.5+(v-127.5)*factor,r*math.sqrt(factor))
                if self.gap is None or self.samples<=5:
                    self.gap = self.distance(box)
                self.confidence = float(probs.max())
                return box,self.bearing(box,box[2]/self.focal,pose)
        if self.faceted:
            return None,pose.new_zeros(4)
        self.vector = None
        return super().locate(rectified,pose,image)

    def cap_direction(self,image,rotation):
        if self.faceted or (self.faceted is None and self.vector is not None):
            if self.vector is not None:
                frame = basis(self.center,self.focal,rotation)
                if (self.detail is not None and self.faceted and self.initial_shape in (2,4)
                        and isinstance(self.correction.memory,FaceTrack)):
                    from .paint_detail import choose_reading
                    memory = self.correction.memory
                    refined = self.detail.read(self.raw_pair,self.optics,self.center,rotation,
                                               self.vector,memory)
                    return frame@choose_reading(self.vector,refined,frame,memory)
                return frame @ self.vector
            return None
        return super().cap_direction(image,rotation)


def terminal_turn(rates,axis,remaining,goal):
    """Keep the cross-axis request and steer the nose along paint travel."""
    if remaining>=.4 or remaining<-.2:
        return rates
    direction = rates.new_tensor(axis[::-1].copy())
    mix = min(1.,(.4-remaining)/.15)
    return (rates+direction*(goal-direction@rates)*mix).clamp(-1.2,1.2)


class FacetMotion(ShapeMotion):
    def step(self,sight,pace):
        if getattr(pace,'deadline_model',None) is not None:
            pace.bearing_yaw = float(sight[1])
            pace.yaw_rate = float(self.track.gyro[2])
        rates,pred = self.pursue(sight,pace)
        if (rates is not None and getattr(pace,'end_rate',None) is not None
                and pace.committed is not None and pace.initial_shape==2
                and (pace.correction.memory.rate or 0.)>5.4):
            rates = terminal_turn(rates,pace.correction.memory.axis,
                                  pace.committed-pace.correction.elapsed,pace.end_rate)
        return rates,pred

    def pursue(self,sight,pace):
        if pace.fused and pace.faceted and pace.box is not None:
            from .pursuit import sphere_center
            # Translation is in a plane perpendicular to the launch axis.
            # A rapidly varying apparent depth can be caused by a turning
            # face. Clip the innovation in the inertial frame, preserving
            # the current image bearing as the fish moves.
            measured = sphere_center(pace.box,pace.optics)
            step = self.track.R @ measured
            depth = self.origin[0]+step[0]
            if not hasattr(self,'plane'):
                self.plane = depth
            elif hasattr(self,'locked_plane') or (self.plane-self.origin[0]<2.15 and
                    pace.anchor_depth(pace.correction.memory.rate or 0.)):
                # Keep measuring the bearing. The partial outline is a poor
                # depth cue once either rim starts leaving the camera.
                if not hasattr(self,'locked_plane'):
                    self.locked_plane = self.plane-(.065 if pace.initial_shape==4 else .035)
                self.plane = self.locked_plane
            elif (pace.coast and self.plane-self.origin[0]<1.65 and
                  self.bank.error is not None and self.bank.error<.075):
                # Once a partial outline fills the eye, its fitted center
                # can be a single face. Advance the established crossing
                # forecast and integrate the remaining range from the IMU.
                pace.box = None
                return super().step(sight,pace)
            else:
                innovation = float(np.clip(depth-self.plane,-.25,.25))
                self.plane += (.20 if pace.samples<35 else .055)*innovation
            if step[0]>.2 and self.plane>self.origin[0]+.2:
                self.depth = self.plane
                self.filtered = measured*((self.plane-self.origin[0])/step[0])
                try:
                    return super().step(sight,pace)
                finally:
                    self.filtered = None
        return super().step(sight,pace)


def experiment(visual,clock,lead,path,arm):
    if path is None or arm not in VARIANTS:
        raise ValueError('Choose a facet reader checkpoint and variant')
    inverse_entry = arm=='surface_inverse'
    entry_choice = arm=='surface_entry' or inverse_entry
    slant = arm=='surface_slant' or entry_choice
    burst = arm=='surface_burst' or slant
    polish = arm=='surface_polish' or burst
    range_fit = arm=='surface_range' or polish
    peak = arm=='surface_peak' or range_fit
    diagonal = arm=='surface_diagonal' or peak
    duel = arm=='surface_duel'
    cross = arm=='surface_cross' or duel
    restart = arm=='surface_restart' or cross
    cadence = arm=='surface_cadence' or restart or diagonal
    stride = arm=='surface_stride' or cadence
    flank = arm=='surface_flank' or stride
    early = arm=='surface_early' or flank
    pairs = arm=='surface_pairs' or early
    windows = arm=='surface_windows' or pairs
    reconsider = arm=='surface_reconsider' or windows
    finish_cube = arm=='surface_finish' or reconsider
    rapid_surfaces = arm=='surface_rapid' or finish_cube
    sparse = arm=='surface_sparse' or rapid_surfaces
    axes_margin = arm=='surface_axes' or sparse
    patient = arm=='surface_patient' or axes_margin
    clearance = arm=='surface_clearance' or patient
    dense = arm=='surface_dense' or clearance
    learned = arm=='surface_fit' or dense
    blind = arm=='surface_memory' or learned
    next_turn = arm=='surface_turn' or blind
    quick = arm=='surface_quick' or next_turn
    margin = arm=='spike_margin' or quick
    refresh = arm=='surface_sync' or margin
    rings = arm=='surface_plan' or refresh
    solid_contact = arm=='solid_contact' or rings
    if solid_contact:
        from .hull_native import surface_ready
        if not surface_ready():
            raise RuntimeError('Surface planning requires edge36.npz and a current build-hull.cmd build')
        arm = 'glimpse'
    memory_net = None
    clock_arm = arm if arm in MEMORY_ARMS and arm.startswith('clock_') else None
    collect_recovery = arm=='memory_collect'
    if arm in MEMORY_ARMS:
        from .swim_memory import load
        kind = 'split' if collect_recovery else arm.split('_')[1]
        if clock_arm:
            kind = 'recovery'
        frame = kind if kind in ('relative','servo') else 'absolute'
        memory_net = load(RUNS/f'swim-memory-{kind}-1/model.pt',kind!='single',frame)
        arm = 'glimpse'
    speed_model = None
    lateral = arm=='lateral'
    deadline_model = None
    slow_arm = arm if arm in SLOW_ARMS else None
    crossing_model = None
    if arm=='student_speed':
        from .crossing_student import load_crossing
        crossing_model = load_crossing(RUNS/'crossing-1/model.pt')
    error_model = None
    if arm=='calibrated':
        from .launch_error import load_error
        error_model = load_error(RUNS/'launch-error-1/model.pt')
    fast_cube = arm=='fast_cube' or slow_arm is not None
    lock_turn = fast_cube or arm in ('locked','advance','lateral')
    advance = DT if fast_cube or arm in ('advance','lateral') else 0.
    if arm=='wide_lead':
        advance += .08
    landing_model = None
    flight_model = None
    if arm=='flight':
        from .flight import load as load_flight
        flight_model = load_flight(RUNS/'flight-1/model.pt')
    if arm in ('landing','corner'):
        from .landing import load as load_landing
        landing_model = load_landing(RUNS/'landing-along-1/model.pt')
    if arm in SPEED_MODELS:
        from .face_speed import load_speed
        wide = arm in ('wide_rapid','wide_lead')
        speed_model = load_speed(SPEED_MODELS[arm],swept=arm!='neural',
                                 rapid=arm=='rapid' or wide,wide=wide)
        if arm=='first_touch':
            speed_model = EntrySpeed(speed_model,load_speed(RUNS/'first-touch-1/model.pt',
                                                           swept=True,first_touch=True))
        elif arm in ENTRY_ARMS:
            speed_model = EntrySpeed(speed_model,load_speed(SPEED_MODELS['rapid'],swept=True,rapid=True))
        if arm in ('deadline','deadline_wait'):
            import hashlib
            from .deadline_policy import load
            deadline_model = load(RUNS/'deadline-1/model.pt')
            speed_model.sha256 = hashlib.sha256((speed_model.sha256+deadline_model.sha256).encode()).hexdigest()
        arm='guided'
    advanced = arm in ('continuous','trim','depth','anchored','sustained','profile','clearance','guided')
    polar = advanced or arm in ('polar','selective','hybrid')
    solid = 'selective' if advanced else {'polar':'terminal','hybrid':'spikes'}.get(arm,arm)
    stereo = solid!='facets'
    fused = solid not in ('facets','stereo')
    reader = load_reader(RUNS/'reader-1/reader.pt',visual)
    if polar:
        from .polar_reader import SectorReader
        reader = SectorReader(reader,POLAR_READER,visual)
    spin = CircularFit(reader,extended=quick,rapid=rapid_surfaces,half_second=windows)
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['steering']!=visual.sha256:
        raise ValueError('Mismatched facet optics')
    net = FacetReader()
    net.sha256 = fingerprint(path)
    net.load_state_dict(data['weights'])
    net.eval().requires_grad_(False)
    def new_swim(*_):
        timing = FacetPace(clock,visual.sight,reader,net,stereo,fused)
        timing.facet_sha256 = net.sha256
        timing.speed_model = speed_model
        if memory_net is not None:
            from .swim_memory import Control
            timing.recurrent = Control(memory_net,collect_recovery)
            if clock_arm:
                from .clock_control import Approach
                clock_dir = 'contact-clock-1' if clock_arm in ('clock_guided','clock_actor') else 'contact-clock-early-1'
                response = RUNS/'motor-response-1/model.pt' if clock_arm in ('clock_motor','clock_limited','clock_risk') else None
                risk = RUNS/'contact-risk-1/model.pt' if clock_arm=='clock_risk' else None
                timing.recurrent.approach = Approach(RUNS/clock_dir/'model.pt',
                                                     memory_net.sha256,clock_arm!='clock_actor',
                                                     full_phase=clock_arm=='clock_turn',response=response,
                                                     limited=clock_arm=='clock_limited',risk=risk)
        timing.deadline_model = deadline_model
        timing.allow_skip = slow_arm=='deadline_wait'
        timing.skipped_turn = False
        timing.crossing_model = crossing_model
        timing.error_model = error_model
        timing.drift = slow_arm in ('drift','tangent')
        timing.tangent_cube = slow_arm=='tangent_cube'
        timing.edge = slow_arm=='edge'
        timing.first_touch = slow_arm=='first_touch'
        timing.arc_early = slow_arm in ('arc_early','radial_entry',*CLEARANCE_ARMS)
        if slow_arm=='paint_detail':
            from .paint_detail import PaintDetail
            timing.detail = PaintDetail(temporal=True)
        if slow_arm=='arc_sr':
            from object_sr import ObjectSR
            timing.outline = ObjectSR(visual.sight.calibration,history=1)
        timing.arc_cube = slow_arm in ARC_ARMS
        timing.arc_distance = .46 if slow_arm in ('wide_arc','wide_dash') else .26
        timing.joint = slow_arm=='joint'
        timing.corner = slow_arm=='corner'
        timing.corner_seconds = 0.
        timing.return_arc = slow_arm=='return_arc'
        timing.flight_model = flight_model
        if solid_contact:
            from .hull_plan import Approach
            timing.refresh_arrival = refresh
            timing.rapid_surfaces = rapid_surfaces
            timing.finish_cube = finish_cube
            timing.reconsider_cube = reconsider
            timing.compare_turns = windows
            timing.pair_glimpses = pairs
            timing.early_crossing = early
            timing.flank = flank
            timing.stride = stride
            timing.cadence = cadence
            timing.restart = restart
            timing.cross = cross
            timing.diagonal = diagonal
            timing.peak = peak
            timing.refine_route = polish
            timing.burst = burst
            timing.slant = slant
            timing.entry_choice = entry_choice
            timing.inverse_entry = inverse_entry
            timing.duel = duel
            timing.surface_max_rate = 13.5 if windows else 11.5 if rapid_surfaces else 9.5 if quick else 8.5
            timing.retry_cube = next_turn
            timing.blind_outline = blind
            timing.blind_clearance = clearance
            timing.refine_retry = patient
            timing.axes_margin = axes_margin
            timing.sparse_spin = sparse
            timing.spike_spread = .065 if margin else 0.
            timing.hull_plan = Approach(2,outline=True,rolling=True,calibrated=True,solid=True,rings=rings)
            if learned:
                from .surface_calibration import SurfaceCalibration
                timing.hull_plan.outline.blind_model = SurfaceCalibration()
                timing.hull_plan.outline.dense = dense
                if range_fit:
                    from .range_model import RangeModel
                    timing.hull_plan.outline.range_model = RangeModel()
        elif slow_arm in HULL_ARMS:
            from .hull_plan import Approach as HullPlan
            timing.hull_plan = HullPlan(
                {'hull_plan':1,'hull_tangent':5,'hull_fast2':2,'hull_return':2,'hull_windows':2,'hull_history':2}.get(slow_arm,3),
                outline=slow_arm not in ('hull_plan','hull_refine'),
                tangent=slow_arm not in ('hull_plan','hull_refine','hull_outline'),
                rolling=slow_arm in ('hull_rolling','hull_calibrated',*FAST_HULL_ARMS),
                calibrated=slow_arm in ('hull_calibrated',*FAST_HULL_ARMS),returning=slow_arm=='hull_return',
                windows=slow_arm in ('hull_windows','hull_history'),
                history=slow_arm in ('hull_history','hull_pose','hull_ranked',*FEEDBACK_ARMS),pose_study=slow_arm=='hull_pose',
                ranked=slow_arm in ('hull_ranked',*FEEDBACK_ARMS),feedback=slow_arm in FEEDBACK_ARMS,
                guarded=slow_arm=='hull_guarded')
        timing.radial_entry = slow_arm in ('radial_entry',*CLEARANCE_ARMS)
        timing.rim_entry = slow_arm in CLEARANCE_ARMS
        timing.landing_model = landing_model
        timing.landing_shift = None
        timing.late_turn = slow_arm=='late_turn'
        timing.end_rate = END_RATES.get(slow_arm)
        timing.bevel = slow_arm=='bevel'
        timing.advance_38 = slow_arm in ('bevel','arc_38')
        timing.velocity_arc = slow_arm in ('velocity_arc','rate_arc')
        timing.rate_arc = slow_arm=='rate_arc'
        timing.frozen_advance = None
        timing.sweep = slow_arm in ('sweep','edge',*ARC_ARMS)
        timing.aligned = slow_arm=='aligned'
        timing.glimpse = slow_arm in ('glimpse','rapid','wide_rapid','wide_lead',*ENTRY_ARMS)
        timing.tangent = slow_arm=='tangent' or timing.glimpse
        timing.fast_tracker = slow_arm in FAST_HULL_ARMS
        timing.slow_arm = 'horizon' if timing.drift or timing.glimpse else slow_arm
        timing.fast_cube = fast_cube
        timing.lock_turn = lock_turn
        timing.advance = advance
        timing.dash_advance = .10 if slow_arm=='wide_dash' else 0.
        timing.lateral = lateral
        if polar:
            timing.polar_sha256 = reader.polar_sha256
        timing.finish = fused and solid!='fused'
        timing.coast = solid in ('through','terminal','repeat_arc')
        timing.include_spikes = solid in ('spikes','confirm','terminal','repeat_arc','selective')
        timing.confirm_turn = solid in ('confirm','repeat_arc')
        timing.terminal = solid in ('terminal','repeat_arc')
        timing.selective = solid=='selective'
        timing.bridge = advanced
        timing.clearance = arm=='clearance'
        timing.guided = arm=='guided'
        timing.profile = arm in ('profile','clearance','guided')
        timing.anchor_cube = arm=='anchored' or timing.profile
        timing.depth_hold = arm=='depth' or timing.anchor_cube
        timing.trim = arm in ('trim','sustained')
        timing.sustained = arm=='sustained' or timing.profile
        return dict(steering=visual,timing=timing,motion=FacetMotion(lead,spin))
    return new_swim
