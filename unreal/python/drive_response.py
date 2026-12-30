"""CPU forward-speed responses shared by all heading candidates."""
import ctypes
from functools import lru_cache
from pathlib import Path
import torch
from torch.nn import functional as F
from body import DT


def water(pilot):
    estimate = getattr(pilot,'speed_estimate',None)
    return (estimate.scale,estimate.current) if estimate is not None else (1.,0.)


def predict(commands:torch.Tensor, v:torch.Tensor, m:torch.Tensor, dt:float,
            w1:torch.Tensor, b1:torch.Tensor, w2:torch.Tensor, b2:torch.Tensor,scale=1.,current=0.):
    speeds = []
    for u in commands.unbind(1):
        h = torch.tanh(F.linear(torch.stack((v,u,m),1),w1,b1))
        thrust = F.linear(h,w2,b2).flatten().clamp(-1.,1.)
        m = .57375*m+.42625*thrust
        flow = v-current
        v = v+dt*(2.1*m-scale*flow*(.55+.7*flow.abs()))/.9
        speeds.append(v)
    return torch.stack(speeds,1)


def responses(pilot,thrust,drives):
    first,_,last = pilot.net.swim
    v = drives.new_full((len(drives),),float(pilot.velocity[0]))
    return predict(drives,v,torch.full_like(v,thrust),DT,first.weight,first.bias,last.weight,last.bias,*water(pilot))


class FrameDrives:
    """Compute both fixed drive schedules during same-frame visual inference."""
    def __init__(self,pilot,thrust):
        import control_fast as fast
        from world import SPEEDS
        from object_memory import LONG
        from joint_intercept import STEPS
        self.pilot = pilot
        self.velocity = float(pilot.velocity[0])
        self.thrust = float(thrust)
        short = torch.tensor(SPEEDS)[:,None].expand(-1,LONG).clone()
        short[2,8:] = .8
        short[3,20:] = 0.
        long = torch.full((4,STEPS),1.6)
        long[1,:8],long[2,:8],long[3,:8] = .8,0.,-.9
        self.schedules = (long,short)
        first,_,last = pilot.net.swim
        self.water = water(pilot)
        self.job = fast.submit(id(self),_both,self.schedules,self.velocity,self.thrust,self.water,
                               first.weight,first.bias,last.weight,last.bias)

    def read(self,passage,drives,index):
        import control_fast as fast
        if (passage.pilot is not self.pilot or self.water!=water(self.pilot) or float(passage.pilot.velocity[0])!=self.velocity
                or float(passage.thrust)!=self.thrust or not torch.equal(drives,self.schedules[index])):
            return responses(passage.pilot,passage.thrust,drives)
        return fast.join(id(self),self.job)[0][index]


KERNEL = Path(__file__).resolve().parents[1]/'Local'/'drive_kernel.dll'


@lru_cache(None)
def native_drive():
    if not KERNEL.exists():
        return None
    fn = ctypes.CDLL(str(KERNEL)).predict_drive
    fn.argtypes = [ctypes.c_int,ctypes.c_float,ctypes.c_float]+[ctypes.c_void_p]*6
    fn.restype = ctypes.c_int
    return fn


def _both(schedules,velocity,thrust,conditions,*weights):
    native = native_drive()
    if (native and conditions==(1.,0.) and DT==.05 and tuple(tuple(t.shape) for t in weights)==((24,3),(24,),(1,24),(1,))
            and all(t.is_contiguous() and t.dtype==torch.float32 and t.device.type=='cpu'
                    for t in (*schedules,*weights))
            and all(t.ndim==2 and t.size(0)==4 and t.size(1)>0 for t in schedules)):
        results = []
        for commands in schedules:
            out = torch.empty_like(commands)
            if not native(commands.size(1),velocity,thrust,commands.data_ptr(),
                          *(t.data_ptr() for t in weights),out.data_ptr()):
                raise RuntimeError('Drive kernel failed')
            results.append(out)
        return tuple(results)
    v = torch.full((4,),velocity)
    m = torch.full_like(v,thrust)
    return tuple(predict(u,v,m,DT,*weights,*conditions) for u in schedules)


def prepared_response(passage,drives,index):
    envelope = getattr(passage.pilot,'envelope',None)
    if envelope is not None and envelope.planning:
        return envelope.responses(drives)
    job = getattr(passage,'frame_drives',None)
    if job is not None:
        return job.read(passage,drives,index)
    return responses(passage.pilot,passage.thrust,drives)
