"""Train terminal speed feedback by differentiating through a rotating cube approach."""
import argparse
import hashlib
from pathlib import Path
import torch
from torch import nn

from .benchmark import fingerprint
from .paint import RADIUS
from .policy import DT


class EntrySpeed(nn.Module):
    """Blend speed heads once per approach, before late acceleration."""
    def __init__(self, original, rapid):
        super().__init__()
        self.original = original
        self.rapid = rapid
        self.sha256 = hashlib.sha256((original.sha256+rapid.sha256).encode()).hexdigest()

    @staticmethod
    def weight(rate,closing):
        # Use the original head within its calibrated range. At higher
        # spin rates keep a margin against catching a rotating corner.
        return min(1.,max(0.,(rate-5.4)/.25))*min(1.,max(0.,(0.96-closing)/.18))

    @staticmethod
    def limit(weight,offsets):
        # The third sample is the predicted displacement one second ahead.
        side_m = float(offsets[:,2].norm())
        return min(weight,max(.12,4*(side_m-.23)))

    def forward(self,*features,weight):
        if weight<=0.:
            return self.original(*features)
        if weight>=1.:
            return self.rapid(*features)
        return self.original(*features).lerp(self.rapid(*features),weight)


class FaceSpeed(nn.Module):
    def __init__(self,wide=False):
        super().__init__()
        widths = (128,96,64) if wide else (32,24)
        layers = []
        previous = 5
        for width in widths:
            layers.extend((nn.Linear(previous,width),nn.SiLU()))
            previous = width
        self.net = nn.Sequential(*layers,nn.Linear(previous,1))

    def forward(self,gap,eta,closing,rate,side):
        # Side is the largest absolute transverse component of the spin
        # tangent. It determines how far a corner reaches on the center ray.
        x = torch.stack((4*(gap-1.3*eta),eta,closing,rate*.25,(side-.85)*5),-1)
        return .76+.84*torch.tanh(self.net(x).squeeze(-1))


def protrusion(theta,side):
    # Radial intersection with the six cube planes. At the center of
    # the painted face the extra distance is zero.
    return RADIUS*(1/torch.maximum(theta.cos().abs(),side*theta.sin().abs())-1)


def support(theta,side):
    """Forward extent of the whole cube for a turn about a transverse axis."""
    other = (1-side.square()).clamp_min(0.).sqrt()
    return RADIUS*(theta.cos().abs()+(side+other)*theta.sin().abs()-1.)


def rollout(model,n,swept=False,rapid=False):
    # Use a distribution of motor lags, gains, optical bias and start
    # distances. No recorded starts or teacher commands enter the loss.
    device = next(model.parameters()).device
    def uniform(a,b):
        return a+(b-a)*torch.rand(n,device=device)
    rate = uniform(3.,8.) if rapid else uniform(1.5,5.6)
    side = uniform(0.,torch.pi/4).cos()
    lag = uniform(.15,.29) if swept else uniform(.19,.34)
    gain = uniform(.90,1.05) if swept else uniform(.84,1.)
    v = uniform(.35,1.05)
    gap = uniform(.95,1.56)
    bias = uniform(-.02,.08)
    phase_error = uniform(-.085,.085)
    previous = v
    cost = 0.
    for step in range(26,0,-1):
        eta = torch.full_like(v,step*DT)
        u = model(gap+bias,eta,v,rate,side)
        coast = -lag*torch.expm1(-DT/lag)
        gap = gap-DT*u*gain-coast*(v-u*gain)
        v = v+(u*gain-v)*(coast/lag)
        theta = rate*(eta-DT)+phase_error
        if swept:
            # Account for the transverse extent near the leading corner.
            # When the face is almost frontal its far edges cannot touch.
            fraction = ((theta-.35)/.48).clamp(0.,1.)
            edge = torch.lerp(protrusion(theta,side),support(theta,side),fraction)
            danger = edge+.045-gap
        else:
            danger = protrusion(theta,side)+.045-gap
        early = torch.where(theta>.44,danger.relu(),0.)
        cost = cost+early.square()*.8+.0003*(u-previous).square()
        previous = u
    if rapid:
        # Late contact costs more angle as spin increases. Approximate
        # time error at cruise speed and retain the preceding rim penalty.
        late = (gap+.045).relu()*rate/1.34
        cost = cost+.14*late.square()
    return (cost+gap.square()+.08*(1.34-v).relu().square()).mean()


def train(out,steps=700,swept=False,rapid=False,device='cpu',wide=False):
    if rapid and not swept:
        raise ValueError('Rapid training requires swept clearance')
    if out.exists():
        raise FileExistsError(out)
    if steps<1:
        raise ValueError('Training requires positive steps')
    torch.manual_seed(6413)
    torch.set_num_threads(1)
    model = FaceSpeed(wide).to(device)
    hardware = torch.cuda.get_device_name() if device=='cuda' else 'CPU'
    print('Training on',hardware,flush=True)
    opt = torch.optim.AdamW(model.parameters(),lr=.006)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps)
    for i in range(steps):
        loss = rollout(model,2048 if rapid else 384,swept,rapid)
        opt.zero_grad()
        loss.backward()
        opt.step()
        schedule.step()
        if i%100==0 or i==steps-1:
            print(i+1,float(loss.detach()),flush=True)
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=model.cpu().state_dict(),dt=DT,radius=RADIUS,steps=steps,
                    swept=swept,rapid=rapid,hardware=hardware,wide=wide),out)


def load_speed(path,*,swept=None,rapid=False,first_touch=False,wide=False):
    data = torch.load(path,map_location='cpu',weights_only=True)
    if data['dt']!=DT or data['radius']!=RADIUS:
        raise ValueError('Speed head requires the calibrated time and distance scale')
    # The original center-ray fit predates the swept training option.
    if swept is not None and data.get('swept',False)!=swept:
        raise ValueError('Speed checkpoint uses the wrong cube clearance model')
    if data.get('rapid',False)!=rapid:
        raise ValueError('Speed checkpoint uses the wrong rate range')
    if data.get('first_touch',False)!=first_touch:
        raise ValueError('Speed checkpoint uses the wrong first-touch objective')
    if data.get('wide',False)!=wide:
        raise ValueError('Speed checkpoint uses the wrong network width')
    model = FaceSpeed(wide)
    model.load_state_dict(data['weights'])
    model.sha256 = fingerprint(path)
    return model.eval().requires_grad_(False)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--steps',type=int,default=700)
    parser.add_argument('--swept',action='store_true')
    parser.add_argument('--rapid',action='store_true')
    parser.add_argument('--wide',action='store_true')
    parser.add_argument('--device',choices=['cpu','cuda'],default='cpu')
    train(**vars(parser.parse_args()))
