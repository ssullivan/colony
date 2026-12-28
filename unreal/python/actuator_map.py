"""Static calibration from actuator commands to normalized body control.

Rows of observed output are equivalent thrust, roll, pitch, yaw efforts in
the pilot frame, measured after settling. They are not raw velocities.
Run this allocation after any guard and before the hardware interface.
"""
import numpy as np


class ActuatorMap:
    def __init__(self, probes, responses):
        u = np.asarray(probes, dtype=float)
        y = np.asarray(responses, dtype=float)
        if (u.ndim != 2 or u.shape[1] < 4 or y.shape != (len(u),4)
                or not np.isfinite(u).all() or not np.isfinite(y).all()
                or (np.abs(u)>1).any()):
            raise ValueError("Expected finite normalized actuator probes and four body outputs")
        # Opposing probes cancel a steady measurement bias. No constant
        # thrust is learned from drift while the motors are at neutral.
        design = np.column_stack((u,np.ones(len(u))))
        fit,_,rank,_ = np.linalg.lstsq(design,y,rcond=None)
        if rank != design.shape[1]:
            raise ValueError("Calibration must excite each actuator independently")
        self.effect = fit[:-1]
        if np.linalg.cond(self.effect)>100 or np.linalg.matrix_rank(self.effect)<4:
            raise ValueError("The layout cannot independently control all four axes")
        self.inverse = np.linalg.pinv(self.effect)

    def allocate(self, action):
        a = np.asarray(action,dtype=float)
        if a.shape!=(4,) or not np.isfinite(a).all():
            raise ValueError("Expected one finite body command")
        motors = a @ self.inverse
        # Preserve simultaneous control ratios if a motor reaches its limit.
        return motors/max(1.,float(np.abs(motors).max()))

    def feedback(self, positions):
        return np.asarray(positions,dtype=float) @ self.effect
