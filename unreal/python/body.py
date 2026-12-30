"""Parallel 20 Hz body training and deployment. No target or scene inputs."""
from pathlib import Path
import argparse
import time
import torch
from torch import nn

ROOT = Path(__file__).parent / "runs" / "body"
DT = .05


class Body(nn.Module):
    def __init__(self,width=1):
        super().__init__()
        # Signed gyro convention here is roll right, nose up, turn right.
        self.register_buffer("a", torch.tensor([.73679,.71000,.68835]))
        self.register_buffer("b", torch.tensor([.37594,.30894,.39938]))
        self.register_buffer("c", torch.tensor([.16850,.13952,.18082]))
        self.register_buffer("gain", (self.b+self.c)/(1-self.a))
        self.register_buffer("sign", torch.tensor([-1.,-1.,1.]))
        self.swim = nn.Sequential(nn.Linear(3,24*width),nn.Tanh(),nn.Linear(24*width,1))
        self.inverse = nn.Parameter(torch.zeros(3))
        # Odd feedback gives zero correction when tracking perfectly.
        self.balance = nn.Sequential(nn.Linear(9,32*width,bias=False),nn.Tanh(),
                                     nn.Linear(32*width,3,bias=False))

    def forward(self, speed, rates, motor, request, angle_error, ref_rate, ref_motor):
        thrust = self.swim(torch.cat((speed,request[:,:1],motor[:,:1]),1))
        error = torch.cat((angle_error,ref_rate-rates,ref_motor-motor[:,1:]),1)
        angles = self.inverse*request[:,1:] + self.balance(error)
        return torch.cat((thrust,angles),1).clamp(-1,1)

    def reference(self, request, w, m, first=False):
        u = request[:,1:]/self.gain
        c = self.c if not first else self.c.new_tensor([.14167,.11729,.15251])
        return self.a*w+self.b*m+c*u, .57375*m+.42625*u


def rollout(net,n,steps,baseline=False):
    # Independently sampled fish. Rates and angle errors are local-axis
    # approximations over short intervals. Linear speed uses forward drag only.
    def uniform(k):
        return 2*torch.rand(n,k)-1
    speed = 1.25*uniform(1)
    w = .65*uniform(3)
    motor = .35*uniform(4)
    error = .55*uniform(3)
    rw,rm = torch.zeros_like(w),torch.zeros_like(w)
    strength = 1+.08*uniform(3)
    drag = 1+.12*uniform(1)
    total = 0.
    for t in range(steps):
        if t % 20 == 0:
            request = torch.cat((.3+1.3*uniform(1),uniform(3)*net.gain*.55),1)
            request[::3,1:] = 0
            request[1::4,0] = 1.6
            request[2::5,0] = -.8 if t==0 else 1.6
        angular = request[:,1:]/net.gain
        if baseline:
            cmd = torch.cat((request[:,:1]/1.4,angular),1).clamp(-1,1)
        else:
            cmd = net(speed,w,motor,request,error,rw,rm)
        rw,rm = net.reference(request,rw,rm)
        nw = net.a*w + strength*(net.b*motor[:,1:]+net.c*cmd[:,1:])
        error = error + DT*(rw-nw)
        motor = .57375*motor+.42625*cmd
        speed = speed + DT*(2.1*motor[:,:1]-drag*speed*(.55+.7*speed.abs()))/.9
        w = nw
        total = total + (12*error.square().mean()+.18*(rw-w).square().mean()
                         +2*(request[:,:1]-speed).square().mean()
                         +.003*(cmd-motor).square().mean())
    return total/steps, torch.stack((error.abs().mean()*57.29578,
                                     (request[:,:1]-speed).abs().mean()))


def update(net,opt,n,steps=32):
    loss,_ = rollout(net,n,steps)
    loss = loss + 3*(net.inverse*net.gain-1).square().mean()
    opt.zero_grad()
    loss.backward()
    nn.utils.clip_grad_norm_(net.parameters(),2.)
    opt.step()
    return loss.detach().item()


@torch.no_grad()
def evaluate(net,baseline=False):
    with torch.random.fork_rng():
        torch.manual_seed(52861)
        return rollout(net,512,60,baseline)[1].tolist()


def train(n,updates,seed):
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    folder = ROOT/str(time.time_ns())
    folder.mkdir(parents=True)
    print(folder,flush=True)
    for size in sorted({1,32,n}):
        test = Body()
        opt = torch.optim.Adam(test.parameters(),lr=.01)
        update(test,opt,size)
        start = time.perf_counter()
        for _ in range(8):
            update(test,opt,size)
        print(size,"fish",round(8*32*size/(time.perf_counter()-start)),
              "training transitions/s",flush=True)
    torch.manual_seed(seed)
    net = Body()
    opt = torch.optim.Adam(net.parameters(),lr=.012)
    print("mean final angle error (deg), signed speed error (m/s)")
    print("open loop",evaluate(net,True),"initial",evaluate(net),flush=True)
    for i in range(1,updates+1):
        if i == int(.8*updates):
            opt.param_groups[0]["lr"] = .002
        loss = update(net,opt,n)
        if i%50==0 or i==updates:
            metrics = evaluate(net)
            print(i,round(loss,5),metrics,net.inverse.detach().tolist(),flush=True)
            torch.save(dict(model=net.state_dict(),optimizer=opt.state_dict(),seed=seed,
                            fish=n,updates=i,metrics=metrics,rng=torch.get_rng_state()),
                       folder/"writing.tmp")
            (folder/"writing.tmp").replace(folder/"latest.pt")


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--fish",type=int,default=256)
    ap.add_argument("--updates",type=int,default=500)
    ap.add_argument("--seed",type=int,default=42)
    args = ap.parse_args()
    if min(args.fish,args.updates)<1:
        ap.error("positive fish and updates required")
    train(args.fish,args.updates,args.seed)
