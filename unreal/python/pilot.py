"""Sensor-only inner loop. Reset once per swim at rest, level."""
import torch
from body import Body, DT


class Pilot:
    def __init__(self,path):
        state = torch.load(path,map_location="cpu",weights_only=True)
        self.net = Body(state.get("width",1))
        self.net.load_state_dict(state["model"])
        self.net.eval()
        self.reset()

    def reset(self):
        from motor_adaptation import MotorAdaptation
        self.adapter = MotorAdaptation()
        self.error = torch.zeros(1,3)
        self.rw = torch.zeros(1,3)
        self.rm = torch.zeros(1,3)
        self.gravity = torch.tensor([0.,0.,9.81])
        self.velocity = torch.zeros(3)
        self.previous = None
        self.speed_estimate = None
        self.envelope = None

    @torch.no_grad()
    def command(self,sensors,request,route=None,*,glide=False,objective=None,fraction=None):
        """Request forward m/s and local roll, pitch, yaw rates in radians/s."""
        s = torch.tensor(sensors,dtype=torch.float32)
        target = torch.tensor(request,dtype=torch.float32).reshape(1,4)
        gyro = s[5:8]
        rates = gyro[None]*self.net.sign
        first = self.previous is None
        if not first:
            # Rotate the last body-frame vectors into the new sensor frame.
            r = -.5*DT*(self.previous+gyro)
            angle = r.norm().clamp_min(1e-8)
            axis = r/angle
            def rotate(v):
                cross = torch.linalg.cross(axis,v)
                return v + angle.sin()*cross + (1-angle.cos())*torch.linalg.cross(axis,cross)
            self.gravity = rotate(self.gravity)
            self.velocity = rotate(self.velocity)+DT*(s[2:5]-self.gravity)
            self.error += DT*(self.rw-rates)
        self.previous = gyro
        action = self.net(self.velocity[:1,None],rates,s[None,11:15],target,
                          self.error,self.rw,self.rm)
        self.adapter.observe(s[13:15].numpy())
        if self.adapter.delay:
            future = self.adapter.predict(self.net,rates,s[None,11:15],target,
                                          self.error,self.rw,self.rm,route)
            action[:,2:] = self.net(self.velocity[:1,None],*future)[:,2:]
        self.rw,self.rm = self.net.reference(target,self.rw,self.rm,first)
        result = action[0].numpy()
        # Inertial speed estimates drift in compound turns. Preserve reverse
        # authority even if the speed loop estimates excessive backward motion.
        if glide:
            result[0] = 0.
            if self.envelope is not None:
                self.envelope.mode = 'glide'
        elif self.envelope is not None and self.envelope.policy is not None:
            result[0] = self.envelope.command(float(request[0]),objective,fraction)
        elif request[0]<0:
            result[0] = min(result[0],max(-1.,.6*float(request[0])))
        return self.adapter.send(result)
