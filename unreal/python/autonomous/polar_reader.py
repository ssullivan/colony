"""Read a torus sector as a circular signal with a shared filter at each azimuth."""
import argparse
from pathlib import Path
import math
import torch
from torch import nn
from torch.nn import functional as F
from .benchmark import fingerprint
from .surface_reader import TORUS


class SectorReader:
    """Keep the existing outline votes. Only replace ring direction readings."""
    def __init__(self,reader,path,visual):
        data = torch.load(path,map_location='cpu',weights_only=True)
        if data['steering']!=visual.sha256:
            raise ValueError('Mismatched polar optics')
        self.reader = reader
        self.sha256 = reader.sha256
        self.polar_sha256 = fingerprint(path)
        self.model = PolarReader()
        self.model.load_state_dict(data['weights'])
        self.model.eval().requires_grad_(False)

    def __call__(self, patch):
        classes, _, _ = self.reader(patch)
        xy = self.model.direction(patch[None])[0]
        confidence = xy.new_tensor([5. if xy.norm()>.65 else -5.])
        return classes,confidence,F.pad(xy,(1,0))


class PolarReader(nn.Module):
    def __init__(self):
        super().__init__()
        theta = torch.arange(64)*math.tau/64
        unit = torch.stack((theta.cos(),theta.sin()),1)
        self.register_buffer('unit',unit)
        self.register_buffer('grid',torch.linspace(.38,1.15,14)[:,None,None]*
                             unit[None]*torch.tensor([1.,-1.])/1.22)
        self.net = nn.Sequential(nn.Conv1d(14,32,5,padding=2,padding_mode='circular'),
                                 nn.BatchNorm1d(32),nn.SiLU(),
                                 nn.Conv1d(32,32,7,padding=3,padding_mode='circular'),
                                 nn.BatchNorm1d(32),nn.SiLU(),
                                 nn.Conv1d(32,24,9,padding=4,padding_mode='circular'),
                                 nn.SiLU(),nn.Conv1d(24,1,1))

    def forward(self,images):
        pixels = F.grid_sample(images[:,None],self.grid.expand(len(images),-1,-1,-1),
                               align_corners=True)[:,0]
        # Remove the radial shading pattern shared by the whole tube.
        normalized = (pixels-pixels.mean(2,keepdim=True))/pixels.std((1,2),keepdim=True).clamp_min(5.)
        return self.net(normalized)[:,0]

    def direction(self,images):
        return self(images).softmax(1) @ self.unit


def train(cache,out,steps):
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(7348)
    torch.set_num_threads(2)
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    data = torch.load(cache,map_location=device,weights_only=True)
    ring = data['shapes']==TORUS
    if not ring.any():
        raise ValueError('Training requires painted torus crops')
    images = data['images'][ring].float()
    directions = F.normalize(data['directions'][ring,1:].float(),dim=1)
    net = PolarReader().to(device)
    opt = torch.optim.AdamW(net.parameters(),lr=.002)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps)
    for i in range(steps):
        idx = torch.randint(len(images),(96,),device=device)
        patch = images[idx]
        xy = directions[idx]
        flip = torch.rand(96,device=device)<.5
        patch[flip] = patch[flip].flip(-1)
        xy[flip,0] *= -1
        patch += torch.randn_like(patch)*1.3
        target = (90*(xy@net.unit.T)).softmax(1)
        logits = net(patch)
        loss = F.cross_entropy(logits,target)
        opt.zero_grad()
        loss.backward()
        opt.step()
        schedule.step()
        if (i+1)%500==0:
            print(i+1,float(loss.detach()),flush=True)
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.save(dict(weights=net.cpu().state_dict(),steering=data['steering']),out)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--steps',type=int,default=2000)
    train(**vars(parser.parse_args()))
