"""Steer along the bearing to a predicted contact, correcting for lateral inertia."""
import math
import numpy as np
from . import hold_control
from .paint import NOSE,RADIUS

EXTRA=('bearing','hybrid')


def control(clock,name,path,mask=0):
    if name not in EXTRA:
        return hold_control.control(clock,name,path,mask)
    c=hold_control.Commit(clock,'axial',path,mask)
    c.blend=name=='hybrid'
    return c


def motion(name):
    return LeadMotion if name in EXTRA else hold_control.motion(name)


def bearing(offsets,lat,gap,eta,forward=0.,lag=.16):
    eta=np.clip(eta,0.,3.)
    target=np.array([np.interp(eta,np.arange(7)*.5,row) for row in offsets])
    coast=lag*(-math.expm1(-eta/lag))
    depth=max(NOSE,gap+NOSE-coast*max(0.,forward))
    up,right=target-coast*lat
    return np.array([math.atan2(up,math.hypot(right,depth)),math.atan2(right,depth)])


def paint_offset(memory,eta,lead):
    """Predict the transverse offset of the paint in vertical, lateral order."""
    angle = math.atan2(memory.phase[1],memory.phase[0])+memory.rate*max(0.,eta-lead)
    reach = RADIUS*math.sin(float(np.clip(angle,-.45,.45)))
    return reach*memory.axis[::-1].copy()


def short_edge(axis):
    """Offset the approach along the spin axis to shorten the leading corner."""
    j = int(np.argmax(np.abs(axis)))
    across = np.eye(2)[j]*np.sign(axis[j])-abs(axis[j])*axis
    return .22*axis+.10*across/max(.4,np.linalg.norm(across))


def aligned_sweep(offsets,axis):
    """Turn harder only if the projected intercept lies along paint travel."""
    return float(offsets[:,3].numpy() @ axis[::-1])>0.


def radial_shift(offsets,axis,eta,rate):
    """Aim for moderate transverse velocity while retaining radial speed."""
    # For speed v and contact radius r, maximizing radial distance per
    # radian of relative rotation gives sin(heading) = v / (r * rate).
    # Convert that heading to an offset at the near side. Reduce it when
    # the moving target already demands a turn in the same direction.
    along = float(offsets[:,3].numpy() @ axis[::-1])
    shift = np.clip(1.3/rate-.22*along,.12,.30)
    return shift*np.clip((1.6-eta)/.5,0.,1.)*axis[::-1].copy()


def rim_shift(axis,eta):
    """Cross the spin track toward the nearest edge of the approaching face."""
    j = int(np.argmax(np.abs(axis)))
    across = np.eye(2)[j]*np.sign(axis[j])-abs(axis[j])*axis
    # Ramp near diagonal spins, where the projecting corner is longest.
    # Bound transverse displacement to about eight degrees of the face.
    weight = np.clip((.97-abs(axis[j]))/.18,0.,1.)
    return .06*weight*np.clip((1.6-eta)/.5,0.,1.)*across[::-1].copy()/max(.1,np.linalg.norm(across))


def return_shift(edge,eta):
    """Pass outside the projecting corner and turn back across the face."""
    outward = np.clip((1.6-eta)/.5,0.,1.)
    inward = np.clip((.75-eta)/.48,0.,1.)
    return edge*outward*(4.-4.5*inward)


class LeadMotion(hold_control.HoldMotion):
    def step(self,sight,pace):
        rates,pred=super().step(sight,pace)
        c=pace.correction
        if rates is None or pace.crossing is None or pace.gap>3.5:
            return rates,pred
        offsets,lat,gyro,v=pace.crossing
        f=self.track.R[:,0]
        angles=np.array([math.asin(np.clip(f[2],-1.,1.)),math.atan2(f[1],f[0])])
        eta=c.arrival-c.elapsed if c.arrival is not None else None
        if c.holding or (eta is not None and eta>3. and v<.45):
            aim=bearing(offsets.numpy(),lat.numpy(),pace.gap+RADIUS,.28)
            weight=1.
        else:
            if eta is None or eta<=0. or eta>3.:
                return rates,pred
            lag=getattr(c,'coast_lag',None)
            sweep = getattr(pace,'sweep',False)
            joint = getattr(pace,'joint',False)
            sweep_rate = 5. if joint or getattr(pace,'corner',False) else 5.4
            if (getattr(pace,'aligned',False) and pace.faceted and pace.initial_shape==2
                    and (c.memory.rate or 0.)>5.4):
                sweep = aligned_sweep(offsets,c.memory.axis)
            if ((getattr(pace,'tangent_cube',False) or sweep) and pace.faceted and pace.initial_shape==2
                    and (c.memory.rate or 0.)>sweep_rate and eta<1.6):
                distance = .165 if getattr(pace,'edge',False) else .11
                if getattr(pace,'arc_cube',False):
                    distance = getattr(pace,'arc_distance',.26)
                shift = distance*min(1.,(1.6-eta)/.5)*c.memory.axis[::-1].copy()
                if getattr(pace,'radial_entry',False):
                    shift = radial_shift(offsets,c.memory.axis,eta,c.memory.rate)
                    if getattr(pace,'rim_entry',False):
                        if getattr(pace,'return_arc',False):
                            if not hasattr(self,'return_edge'):
                                self.return_edge = rim_shift(c.memory.axis,1.)
                            shift += return_shift(self.return_edge,eta)
                        else:
                            shift += (2. if joint else 1.)*rim_shift(c.memory.axis,eta)
                        if getattr(pace,'landing_shift',None) is not None:
                            shift += pace.landing_shift
                if getattr(pace,'bevel',False):
                    if not hasattr(self,'edge_offset'):
                        self.edge_offset = short_edge(c.memory.axis)[::-1].copy()
                    shift = self.edge_offset*min(1.,(1.6-eta)/.5)
                if getattr(pace,'late_turn',False):
                    # Build sideways velocity closer to impact so the hull
                    # follows the patch through the last fraction of a turn.
                    shift = .36*np.clip((1.15-eta)/.55,0.,1.)*c.memory.axis[::-1].copy()
                offsets = offsets+offsets.new_tensor(shift)[:,None]
            if (getattr(pace,'tangent',False) and pace.faceted and pace.initial_shape==4
                    and (c.memory.rate or 0.)>4. and eta<1.6):
                # Move to the outgoing side before the rotating rim arrives.
                shift = .095*min(1.,(1.6-eta)/.5)*c.memory.axis[::-1].copy()
                offsets = offsets+offsets.new_tensor(shift)[:,None]
            if getattr(pace,'transverse',None) is not None and pace.crossing_time is not None:
                offsets = offsets+offsets.new_tensor(pace.transverse)[:,None]
            if (getattr(pace,'slow_arm',None)=='paint_lead' and pace.crossing_time is not None
                    and c.memory.rate is not None):
                shift = paint_offset(c.memory,eta,pace.crossing_lead)
                offsets = offsets+offsets.new_tensor(shift)[:,None]
            # At intermediate rates retain the reserve model's learned turn
            # correction. The forward drift term addresses slower crossings.
            if lag is None or (getattr(c,'strategy',None)=='intercept'
                               and (c.memory.rate is None or c.memory.rate>.85)):
                aim=bearing(offsets.numpy(),lat.numpy(),pace.gap,eta)
            else:
                aim=bearing(offsets.numpy(),lat.numpy(),pace.gap,eta,v,lag)
            # If a launch correction is already pending, adding a second
            # lateral correction can carry the hull past the painted face.
            ready = getattr(pace,'glimpse',False) and pace.revise_tick>6
            if sweep and pace.faceted and pace.initial_shape==2 and (c.memory.rate or 0.)>sweep_rate:
                gain = np.clip(min(2.2-eta,eta-.25)/.55,0.,1.)
                aim += gain*np.clip(.65*aim,-.20,.20)
            if ((getattr(pace,'drift',False) or ready) and pace.faceted and pace.initial_shape==2
                    and .7<(c.memory.rate or 0.)<1.15 and pace.crossing_time is not None
                    and pace.crossing_lead<=0.):
                # Establish motion toward a moving face before the nose
                # reaches the leading corner. Taper through the last turn.
                gain = np.clip(min(1.9-eta,eta-.25)/.45,0.,1.)
                aim += gain*np.clip(.4*aim,-.17,.17)
            if (getattr(pace,'lateral',False) and pace.faceted and pace.initial_shape==2
                    and (c.memory.rate or 0.)>2.):
                # Build lateral velocity before the final acceleration.
                # Taper the correction as the hull reaches the face.
                gain = np.clip(min(2.6-eta,eta-.3)/.6,0.,1.)
                aim += gain*np.clip(.32*aim,-.13,.13)
            weight=.5 if c.blend else 1.
            # Avoid discontinuous last-frame turns as the remaining distance vanishes.
            weight*=min(1.,eta/.35)
        command=np.clip(4.*(aim-angles)-.38*gyro.numpy(),-1.2,1.2)
        return rates.lerp(rates.new_tensor(command),float(weight)),pred
