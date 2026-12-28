"""Learn a motion-sensitive retinal map from paired camera recordings."""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from study import pool
from retina import coarse


def inward(frames,direction):
    """Compare horizontal block matches on the candidate side, in pixels."""
    now,old = frames.chunk(2)
    if direction<0:
        now,old = now.flip(-1),old.flip(-1)
    # Flip left entries to the right. Positive shifts move toward center.
    # Compare the same interior strip against past offsets up to 6 cells.
    strip = now[:,5:27,17:26]
    offsets = old[:,5:27,11:32].unfold(2,9,1)
    errors = (offsets-strip.unsqueeze(2)).abs().mean((0,1,3))
    return bool(errors[8:].min()<.89*errors[:8].min())


def local_entry(frames,direction):
    """Look for inward edge motion against a nearly stationary background."""
    now,old = frames.chunk(2)
    if direction<0:
        now,old = now.flip(-1),old.flip(-1)
    # A moving camera changes texture on the opposite side as well.
    if (now[:,:,:20]-old[:,:,:20]).abs().mean()>.008:
        return False
    # On the right, a leading contour moving left has matching temporal
    # and spatial gradient signs. Count only changing peripheral pixels.
    mean = (now+old)*.5
    dx = mean[:,:,24:]-mean[:,:,22:-2]
    dt = now[:,:,23:-1]-old[:,:,23:-1]
    evidence = dx*dt
    return bool(evidence.sum()>.12 and evidence.sum()>.18*evidence.abs().sum())


class Orient(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(4,12,5,padding=2),nn.SiLU(),
                                 nn.Conv2d(12,12,3,padding=1),nn.SiLU(),
                                 nn.Conv2d(12,1,3,padding=1))

    def forward(self,x):
        now,old = x.chunk(2,1)
        contrast = now-F.avg_pool2d(now,7,1,3,count_include_pad=False)
        return self.net(torch.cat((contrast,now-old),1)*5).squeeze(1)

    @torch.no_grad()
    def turn(self,eyes,sensors=None,fish=None):
        x = coarse(eyes) if eyes.ndim==3 else eyes
        response = (self(x).sigmoid()-.55).relu()
        motion = (x[:,:2]-x[:,2:]).abs().mean(1)
        response *= (motion*15).clamp(max=1)
        axis = (torch.arange(32,device=x.device)-15.5)/16
        mass = response.sum((1,2))
        center = (response*axis).sum((1,2))/mass.clamp_min(.01)
        if fish is not None:
            # Acquire only at an outer edge. Suppress reef flow during pitch.
            # The short latch permits following that same side toward center.
            for i,f in enumerate(fish):
                if abs(sensors[i,6])>.35 or f.escape.phase:
                    f.fixation = 0
                elif not f.fixation and center[i].abs()>.71 and mass[i]>.65 and (
                        inward(x[i],center[i]) or local_entry(x[i],center[i])):
                    f.fixation = 26 if center[i]>0 else -26
                if center[i]*f.fixation<=0:
                    center[i] = 0.
                if f.fixation:
                    f.fixation += -1 if f.fixation>0 else 1
        # Fade out inside the central 96 pixels. Positive yaw turns right.
        return center.sign()*((center.abs()-.25)*2).clamp(0,1)*(mass/2).clamp(0,1)


def orient_route(net,eyes,routes,sensors=None,fish=None):
    if net is None:
        return routes
    aimed = routes.clone()
    yaw = net.turn(eyes,sensors,fish)
    # Keep the learned route's deliberate turns and the pilot's rate limits.
    aimed[:,:,1] += yaw[:,None]*(1-aimed[:,:,1].abs()/(820/440)).clamp(0,1)
    return aimed


def restore_motion(ck):
    if ck.get("motion") is None:
        return None
    net = Orient()
    net.load_state_dict(ck["motion"])
    return net.eval()


def examples(folder):
    # Match recordings with identical body motion and different visual targets.
    # Differences provide offline supervision only. Each inference sees one clip.
    for path in sorted(folder.glob("*_7.npz")):
        other = path.with_name(path.name.replace("_7.npz","_187.npz"))
        with np.load(path) as a,np.load(other) as b:
            np.testing.assert_array_equal(a["sensors"],b["sensors"])
            pair = [pool(d["eyes"]) for d in (a,b)]
        change = (pair[0]-pair[1]).abs().amax(1)
        mask = F.max_pool2d(change[:,None],3,1,1)[:,0]>.12
        for clip in pair:
            x = torch.cat((clip,clip[(torch.arange(len(clip))-4).clamp_min(0)]),1)
            yield x,mask.float()


def background(folder):
    # Early route frames from routine swim starts without peripheral entry.
    clips = []
    for seed in range(20000,20024):
        with np.load(folder/f"{seed}.npz") as d:
            frames = d["eyes"]
            for row in (0,3):
                images = pool(frames[row,:min(6,int(d["valid"][row]))])
                clips.append(torch.cat((images[1:],images[:-1]),1))
    return torch.cat(clips)


def train(folder,output,reefs=None,initial=None):
    torch.manual_seed(432)
    torch.set_num_threads(2)
    x,y = map(torch.cat,zip(*examples(folder)))
    net = Orient()
    if initial:
        net.load_state_dict(torch.load(initial,weights_only=True))
    bg = background(reefs) if reefs else None
    opt = torch.optim.AdamW(net.parameters(),lr=.0015 if initial else .003)
    for step in range(300 if initial else 450):
        ids = torch.randint(len(x),(32,))
        batch,label = x[ids],y[ids]
        if bg is not None:
            batch[-10:] = bg[torch.randint(len(bg),(10,))]
            label[-10:] = 0
        if step%2:
            batch,label = batch.flip(-1),label.flip(-1)
        # Include stationary images as negatives, and vary contrast.
        batch[:4,2:] = batch[:4,:2]
        label[:4] = 0
        batch = batch*(.6+.8*torch.rand(len(ids),1,1,1))
        logits = net(batch)
        loss = F.binary_cross_entropy_with_logits(logits,label,pos_weight=torch.tensor(6.))
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%100==0:
            print(step,loss.item(),flush=True)
    torch.save(net.state_dict(),output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--reefs",type=Path)
    p.add_argument("--initial",type=Path)
    args = p.parse_args()
    train(args.folder,args.output,args.reefs,args.initial)
