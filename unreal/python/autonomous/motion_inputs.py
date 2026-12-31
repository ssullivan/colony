"""Causal approach features from sensor traces. Never read scene labels here."""
import math
import numpy as np

from course_hold import InertialTrack
from .policy import DT


def snapshot(timing,sensors,motion,sight,general,outer,orbit):
    """All supplied histories end at the current exposure, before actuation."""
    track = InertialTrack()
    origin = np.zeros(3)
    for sample in sensors:
        track.update(sample)
        origin += DT*track.velocity
    gap,speed = timing[-1,3:5]
    t = outer[-1] if outer else {}
    def val(name,default=0.):
        x = t.get(name)
        return default if x is None or not math.isfinite(x) else x
    closing = val('closing',track.velocity[0])
    eta = val('phase_time',gap/max(1.,closing))
    pos = motion[-1]-origin[[2,1],None]
    vel = 2*(pos[:,1]-pos[:,0])
    accel = 4*(pos[:,2]-2*pos[:,1]+pos[:,0])
    lateral = track.velocity[[2,1]]
    rate = val('rate')
    observations = [(i,np.array(norm)) for i,(_,_,norm) in enumerate(general) if norm is not None]
    axis = np.zeros(2)
    phase = np.zeros(3)
    tangent = np.zeros(3)
    age = 0.
    if observations:
        j,n = observations[-1]
        age = (len(timing)-1-j)*DT
        xy = np.array([o[1][1:] for o in observations[-40:]])
        axis = np.linalg.eigh(xy.T@xy)[1][:,-1]
        slope = sum((b[1]-a[1] for a,b in zip(observations[:-1],observations[1:])
                     if b[0]-a[0]<=3),np.zeros(3))
        if slope[1:]@axis<0:
            axis = -axis
        theta = math.atan2(n[1:]@axis,-n[0])+age*rate
        phase = np.r_[-math.cos(theta),axis*math.sin(theta)]
        tangent = np.r_[math.sin(theta),axis*math.cos(theta)]
    elif orbit is not None:
        y,z,rate = orbit[-1]
        phase,tangent = np.array([0.,y,z]),np.array([0.,-z,y])
    tau = np.clip(eta,0.,3.)
    future = math.cos(rate*tau)*phase+math.sin(rate*tau)*tangent
    offset = np.array([np.interp(tau,np.arange(7)*.5,row) for row in pos])
    delta = vel-lateral
    along = axis[::-1]
    across = np.array([-along[1],along[0]])
    return {
        'timing':[gap,eta,closing,abs(rate),max(abs(axis))],
        'object':[*pos[:,0],*vel,*accel,*pos[:,1:].flatten(),val('radial'),val('closest_s'),
                  val('range_m'),val('miss_m'),*sight[-1,:3]],
        'paint':[rate,*axis,*phase,*tangent,*future,*(t.get('mark') or [0.]*3),
                 val('window_s'),val('width_s'),*timing[-1,6:]],
        'quality':[age,float(bool(observations)),val('sigma'),val('confidence'),
                   val('lost_s'),val('center_error'),float(t.get('outline',False)),sight[-1,3],
                   *timing[-10:,2]],
        'body':[speed,*track.velocity,*track.R[:,0],*track.gyro,*sensors[-1,11:],
                val('delay_ticks'),val('queued'),val('speed_bias')],
        'relative':[*delta,*offset,delta@along,delta@across,offset@along,offset@across,
                    lateral@along,lateral@across,*((future[1:][::-1]*.425)+offset),
                    gap-closing*tau,gap-1.3*tau],
        'history':[*timing[-10::2,:5].flatten(),*sight[-10::2,:3].flatten(),
                   *(motion[-1,:,0]-motion[-6,:,0]),*(motion[-6,:,0]-motion[-11,:,0])]
    }


def extract(e):
    timing = e['timing'].numpy()
    tick = next((i for i in range(10,len(timing)) if 0.<timing[i,3]<=1.6),None)
    if tick is None:
        return None,None
    stop = tick+1
    def prefix(key):
        return e[key][:stop].numpy()
    groups = snapshot(timing[:stop],prefix('sensors'),prefix('motion'),prefix('sight'),
                      e.get('general',[])[:stop],e.get('outer',[])[:stop],
                      prefix('orbit') if 'orbit' in e else None)
    return tick,groups
