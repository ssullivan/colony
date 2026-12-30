"""Learn fixation priority from camera pairs. Outputs conjugate yaw, pitch in degrees."""
import argparse
import math
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from study import pool

TAN = math.tan(math.radians(42.5))
LIMIT = torch.tensor([32.,22.])
SCAN = torch.tensor([[.24,.10],[-.10,.24],[-.24,-.10],[.10,-.24]])
axis = (torch.arange(32)-15.5)/16
Y,X = torch.meshgrid(-axis,axis,indexing="ij")


def local_peak(logits):
    """Keep only activity near the most strongly supported fixation."""
    w = (logits.sigmoid()-.77).relu()
    support = F.avg_pool2d(w[:,None],5,1,2)[:,0]
    index = support.flatten(1).argmax(1)
    dx = X-X.flatten()[index,None,None]
    dy = Y-Y.flatten()[index,None,None]
    return logits.masked_fill(dx.square()+dy.square()>(5/16)**2,-100.)


class Gaze(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(4,16,5,padding=2),nn.SiLU(),
            nn.Conv2d(16,16,3,padding=1),nn.SiLU(),nn.Conv2d(16,8,3,padding=1),
            nn.SiLU(),nn.Conv2d(8,1,1))

    def enable_detail(self):
        if not hasattr(self,"fine"):
            self.fine = nn.Conv2d(10,16,3,padding=1,bias=False)
            nn.init.zeros_(self.fine.weight)

    def enable_peak(self):
        # Only experimental weights serialize the optional readout.
        if not hasattr(self,"peak"):
            self.register_buffer("peak",torch.tensor(True))

    def readout(self,features):
        logits = self.net[-1](features).squeeze(1)
        return local_peak(logits) if getattr(self,"peak",False) else logits

    def features(self,x,detail=None):
        local = x-F.avg_pool2d(x,7,1,3,count_include_pad=False)
        h = self.net[0](torch.cat((x-.5,local*4),1))
        if detail is not None and hasattr(self,"fine"):
            h = h+self.fine(8*detail)
        return self.net[1:-1](h)

    def forward(self,x,detail=None):
        return self.readout(self.features(x,detail))

    @torch.no_grad()
    def aim(self,image,pose,tick,history=None,detail=None,logits=None):
        # Each cell can attract fixation. Weak evidence lets the eyes recenter.
        if logits is None:
            logits = self(image[None]) if detail is None else self(image[None],detail[None])
        priority = (logits[0].sigmoid()-.77).relu()
        if history is not None:
            # Start a fixation on a newly salient patch. Reject scene-wide
            # image motion and never feed an eye-induced change back as onset.
            old = history[0] if history else image
            history.append(image)
            if pose.norm()<.5:
                change = (image-old).abs().mean(0)
                novelty = (change-2*change.mean()-.035).relu()
                local = F.max_pool2d(novelty[None],5,1,2)[0]
                priority *= (local*5).clamp(max=1)
            else:
                # Keep tracking the selected region rather than jumping across
                # the frame whenever a different feature becomes salient.
                priority *= torch.exp(-2*(X.square()+Y.square()))
        mass = priority.sum()
        xy = torch.stack([(priority*grid).sum() for grid in (X,Y)])/mass.clamp_min(.01)
        err = torch.rad2deg(torch.atan(xy*TAN))
        confidence = ((mass-1.2)/2.5).clamp(0,1)
        demand = pose*(.80+.20*confidence)+.64*err*confidence
        if confidence>.6 and err.norm()<4:
            demand += SCAN[tick%4]
        return torch.clamp(demand,-LIMIT,LIMIT)


def restore_gaze(ck):
    if ck.get("gaze") is None:
        return None
    net = Gaze()
    if "fine.weight" in ck["gaze"]:
        net.enable_detail()
    if "peak" in ck["gaze"]:
        net.enable_peak()
    net.load_state_dict(ck["gaze"])
    return net.eval()


def body_view(x,pose):
    """Rotate a stereo view back to body axes using just the eye encoder."""
    yaw,pitch = torch.deg2rad(pose)
    right = X*TAN
    up = Y*TAN
    forward = yaw.cos()+right*yaw.sin()
    horizontal = -yaw.sin()+right*yaw.cos()
    depth = forward*pitch.cos()+up*pitch.sin()
    vertical = -forward*pitch.sin()+up*pitch.cos()
    grid = torch.stack((horizontal,-vertical),-1)/(TAN*depth.clamp_min(.01)[...,None])
    return F.grid_sample(x[None],grid[None],align_corners=False,padding_mode="border")[0]


def examples(folder):
    images,labels = [],[]
    for path in sorted(folder.glob("*.npz")):
        seed = path.stem.split("_")[0]
        with np.load(path) as d,np.load(folder/f"{seed}_0_0.npz") as blank:
            x = pool(d["eyes"])
            # Only training pairs need a background recording.
            changed = (x-pool(blank["eyes"])).abs().amax(1)>.07
            mask = F.max_pool2d(changed[:,None].float(),3,1,1)[:,0]
            images.append(x)
            labels.append(mask)
    return torch.cat(images),torch.cat(labels)


def train(folder,out,steps,extra=None):
    torch.manual_seed(563)
    torch.set_num_threads(2)
    x,y = examples(folder)
    if extra:
        images,labels = examples(extra)
        x,y = torch.cat([x,images]),torch.cat([y,labels])
    model = Gaze()
    opt = torch.optim.AdamW(model.parameters(),lr=.003)
    for step in range(steps):
        ids = torch.randint(len(x),(32,))
        # Shift camera pairs and masks together to cover both axes.
        a,b = x[ids],y[ids]
        if step%2:
            a,b = a.flip(-1),b.flip(-1)
        shift = (int(torch.randint(-10,11,())),int(torch.randint(-9,10,())))
        grid = torch.stack((X,-Y),-1)-torch.tensor(shift)/16
        grid = grid[None].expand(len(a),-1,-1,-1)
        # Shrink paired views to expose the map to smaller angular targets.
        if extra and step%3==0:
            grid = grid*(1+torch.rand(len(a),1,1,1)*1.3)
        a = F.grid_sample(a,grid,padding_mode="border",align_corners=False)
        b = F.grid_sample(b[:,None],grid,align_corners=False)[:,0]
        logits = model(a)
        loss = F.binary_cross_entropy_with_logits(logits,b,pos_weight=torch.tensor(5.))
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%80==0:
            print(step,loss.item(),flush=True)
    torch.save(model.state_dict(),out)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--steps",type=int,default=600)
    p.add_argument("--extra",type=Path)
    args = p.parse_args()
    train(args.folder,args.output,args.steps,args.extra)
