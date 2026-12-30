"""Fit only the fin policy by backpropagation through short body rollouts."""
import argparse
from pathlib import Path
import torch
from course_hold import CourseNet,body_hash,remaining_yaw,A,B,DT,DECAY
from body import Body


def rollout(net,body,n,steps,baseline=False):
    """SI units, in the frame of the desired line at turn release."""
    def signed():
        return 2*torch.rand(n)-1
    index = torch.arange(n)
    turned = index%2==1
    yaw = 1.35*signed()*turned
    rudder = yaw/(820/440)
    angle = -remaining_yaw(yaw,rudder)
    mass = .9+.06*signed()
    drag = 1+.1*signed()
    strength = 1+.12*signed()
    lag = DECAY+.055*signed()
    current = .08*signed()
    slope = .025*signed()
    along = .06*signed()
    # Turns leave momentum pointing outside the new line. Include starts
    # from rest, cruising, coasting after thrust, and backing up.
    request = .98+.62*signed()
    request[index%11==8] = -.65
    glide = (index//2)%3==1
    launch = (index//2)%3==0
    speed = torch.where(launch & ~turned,0.,request*(.86+.14*signed()))
    slip = (-.20*yaw*speed+current+.035*signed())*(speed!=0)
    motor = (speed*(.55+.7*speed.abs())/2.1).clamp(-1.,1.)
    vx = speed*angle.cos()-slip*angle.sin()
    vy = speed*angle.sin()+slip*angle.cos()
    fin = torch.zeros_like(vy)
    y = torch.zeros_like(vy)
    err = torch.zeros_like(vy)
    bias = .006*signed()
    previous = vy+bias
    u = fin
    loss = 0.
    worst = y
    for i in range(steps):
        c,s = angle.cos(),angle.sin()
        forward = vx*c+vy*s
        sensed = vy+bias+.002*signed()
        if i:
            err = (err+.5*DT*(sensed+previous)).clamp(-.16,.16)
        previous = sensed
        last = u
        u = (torch.zeros_like(y) if baseline else
             net(err,sensed,fin,-s*forward,yaw*forward))
        fin = lag*fin+(1-lag)*u
        thrust = body.swim(torch.stack((forward,request,motor),1)).flatten().clamp(-1,1)
        motor = DECAY*motor+(1-DECAY)*torch.where(glide,0.,thrust)
        flow = current+slope*torch.sin(vx.detach()*i*DT)
        x_water = (vx-along)*c+(vy-flow)*s
        y_water = (vy-flow)*c-(vx-along)*s
        fx = 2.1*motor-drag*x_water*(.55+.7*x_water.abs())
        fy = 1.55*strength*fin-drag*y_water*(3.+1.8*y_water.abs())
        vx = vx+DT*(fx*c-fy*s)/mass
        next_v = vy+DT*(fx*s+fy*c)/mass
        y = y+.5*DT*(vy+next_v)
        vy = next_v
        next_yaw = A*yaw+B*rudder
        angle = angle+.5*DT*(yaw+next_yaw)
        yaw,rudder = next_yaw,DECAY*rudder
        worst = torch.maximum(worst,y.abs())
        loss = loss+(400*y.square()+3*vy.square()+.006*u.square()+
                     .025*(u-last).square()).mean()
    metrics = torch.stack([x[mask].mean() for mask in (~turned,turned,glide)
                           for x in (y.abs(),worst)])
    return loss/steps,metrics.detach()


@torch.no_grad()
def evaluate(net,body,baseline=False):
    with torch.random.fork_rng():
        torch.manual_seed(50219)
        cost,stats = rollout(net,body,1024,80,baseline)
        return float(cost),(100*stats).tolist()


def train(checkpoint,out,updates=400,fish=256,seed=6195,width=1):
    if out.exists():
        raise FileExistsError(out)
    if fish<4 or updates<1 or width<1:
        raise ValueError('Need at least four fish, positive updates and width')
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    source = torch.load(checkpoint,map_location='cpu',weights_only=True)
    path = source.get('body',checkpoint)
    init = torch.load(path,map_location='cpu',weights_only=True)
    body = Body(init.get('width',1)).eval().requires_grad_(False)
    body.load_state_dict(init['model'])
    net = CourseNet(width)
    # Replay the exact compact training stream independently of layer sizes.
    torch.manual_seed(seed)
    Body()
    CourseNet()
    opt = torch.optim.Adam(net.parameters(),lr=.015)
    print('Final and peak mean lateral cm for straight, after turn, glide')
    baseline = evaluate(net,body,True)
    print('No correction',baseline)
    best = float('inf')
    out.parent.mkdir(exist_ok=True,parents=True)
    for i in range(1,updates+1):
        if i==int(.8*updates):
            opt.param_groups[0]['lr'] = .003
        loss,_ = rollout(net,body,fish,60)
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if i%25==0 or i==updates:
            val,stats = evaluate(net,body)
            print(i,round(val,6),[round(x,3) for x in stats],flush=True)
            if val<best:
                best = val
                state = dict(version=1,width=width,model=net.state_dict(),body=body_hash(path),
                             fish=fish,seed=seed,updates=i,steps=60,validation=val,
                             cm=stats,baseline=baseline)
                torch.save(state,out.with_suffix('.tmp'))
                out.with_suffix('.tmp').replace(out)
    print('Best validation',best)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('checkpoint',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--updates',type=int,default=400)
    p.add_argument('--fish',type=int,default=256)
    p.add_argument('--seed',type=int,default=6195)
    p.add_argument('--width',type=int,default=1)
    train(**vars(p.parse_args()))
