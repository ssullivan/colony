"""Short-horizon attention in rectified eye pixels. No simulator target data."""
import numpy as np
from interception import rotate


def projected_paths(track,odom,t):
    if track.last is None or not 0 <= t-track.last < .7:
        return None
    age = t-track.last
    body = (track.paths([age])[:,0]-odom.x)@odom.R-odom.mount
    rig = odom.rig
    uv,sigma = [],[]
    spread = np.sqrt(track.variance.sum()+(.5*age)**2)
    for side in (-1,1):
        camera = (body-[0.,rig.baseline if side==1 else 0.,0.])@rig.camera(odom.pose,side).numpy()
        depth = camera[:,0]
        scale = rig.focal/np.maximum(.2,depth)
        pixels = 127.5+camera[:,1:]*[1.,-1.]*scale[:,None]
        pixels[depth<=.2] = np.inf
        uv.append(pixels)
        sigma.append(np.clip(4.+scale*(.12+spread),5.,60.))
    return np.asarray(uv),np.asarray(sigma),track.prob,(1.-age/.7)/(1.+spread)


def attention(field,left,right):
    """Return a bounded ranking weight, never measurement confidence."""
    if field is None:
        return 1.
    centers,sigma,prob,strength = field
    residual = (centers-np.asarray([left[:2],right[:2]])[:,None,:])/sigma[:,:,None]
    support = np.exp(-.25*np.square(residual).sum(axis=(0,2)))
    return float(1.+.65*strength*(support@prob))


def look_ahead(odom,track,t,aim,confidence):
    # Predict through 100 ms of target motion and the fish's own translation
    # and rotation. Angles are absolute in the future body frame.
    if track.last is None or not 0<=t-track.last<.35 or len(track.history)<2:
        return aim
    dt = .1
    age = t-track.last
    position = track.prob@track.paths([age+dt])[:,0]
    R = odom.R@rotate(dt*odom.gyro) if odom.gyro is not None else odom.R
    x,y,z = (position-odom.x-dt*odom.v)@R-odom.mount-[0.,odom.rig.baseline/2,0.]
    if x<.25:
        return aim
    bearing = np.degrees([np.arctan2(y,x),np.arctan2(z,np.hypot(x,y))])
    gain = min(.35,confidence*.5)*(1.-age/.35)
    correction = np.clip((bearing-aim)*gain,-2.,2.)
    return np.clip(aim+correction,[-32.,-22.],[32.,22.]).tolist()
