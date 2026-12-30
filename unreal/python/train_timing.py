"""Distill first-contact costs from randomized rollouts of the fitted speed model."""
import argparse
import torch
from torch import nn


def train(source,out,steps=750,resume=False):
    torch.manual_seed(2484 if resume else 582)
    torch.set_num_threads(2)
    state = torch.load(source,map_location='cpu',weights_only=True)
    if resume:
        state = state.get('rim_state',state)
    gain0,gain1 = state['drive']
    policy = nn.Sequential(nn.Linear(3,32),nn.Tanh(),nn.Linear(32,32),nn.Tanh(),nn.Linear(32,4))
    if resume:
        with torch.no_grad():
            for dest,src in zip(policy.parameters(),state['timing'],strict=True):
                if dest.shape!=src.shape:
                    raise ValueError('Unexpected timing policy shape')
                dest.copy_(src)
    opt = torch.optim.AdamW(policy.parameters(),lr=.0006 if resume else .006)
    # Try eight ticks of each control followed by cruise. Integrate only to
    # the first crossing. Randomize actuator response and initial velocity.
    commands = torch.full((1,4,120),1.6)
    commands[:,:,:8] = torch.tensor([1.6,.8,0.,-.9])[None,:,None]
    k = torch.arange(1,121)[None,None,:]
    def batch(n,width):
        gap = .05+torch.rand(n,1)*3.5
        speed = -.2+torch.rand(n,1)*1.9
        a = (gain0+.025*(torch.rand(n,1,1)-.5)).clamp(.7,.99)
        steady = gain1/(1-gain0)+.1*(torch.rand(n,1,1)-.5)
        # Analytic response of the learned one-pole motor model.
        distance = (.05*(a**k*speed[:,:,None]+steady*commands[:,:,:1]*(1-a**k)
                        +steady*(1.6-commands[:,:,:1])*(1-a**(k-8).clamp_min(0)))).cumsum(2)
        reached = distance>=gap[:,:,None]
        j = reached.int().argmax(2)
        prev = torch.cat((torch.zeros_like(distance[:,:,:1]),distance[:,:,:-1]),2)
        lo = prev.gather(2,j[:,:,None]).squeeze(2)
        hi = distance.gather(2,j[:,:,None]).squeeze(2)
        eta = .05*(j+(gap-lo)/(hi-lo).clamp_min(.00001))
        eta = torch.where(reached.any(2),eta,6.)
        window = (eta[:,:1]+torch.rand(n,1)*1.6-.25).clamp_min(.01)
        err = abs(eta-window)
        cost = (err/width).clamp_max(12.)+torch.tensor([0.,.08,.25,.85])
        x = torch.cat((gap,speed,window),1)
        return x,cost-cost.min(1,keepdim=True).values,err

    if resume:
        # Keep calibration cases separate from the new random training stream.
        with torch.random.fork_rng():
            torch.manual_seed(94821)
            held,_,errors = batch(8192,.05)

        @torch.no_grad()
        def evaluate():
            return float(errors.gather(1,policy(held).argmin(1,keepdim=True)).mean())

        before = evaluate()
    for step in range(steps):
        width = (.25,.10,.05)[3*step//steps]
        x,y,_ = batch(384,width)
        pred = policy(x)
        loss = nn.functional.smooth_l1_loss(pred,y)
        opt.zero_grad()
        loss.backward()
        opt.step()
        if (step+1)%(steps//3)==0:
            with torch.no_grad():
                x,_,err = batch(4096,width)
                chosen = err.gather(1,policy(x).argmin(1,keepdim=True))
                print(width,'mean absolute seconds cruise / learned',float(err[:,0].mean()),float(chosen.mean()))
    if resume:
        print('Calibration MAE seconds before / after',before,evaluate())
    state['timing'] = [p.detach().clone() for p in policy.parameters()]
    torch.save(state,out)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('out')
    parser.add_argument('--resume',action='store_true',help='Continue existing timing weights with fresh optimizer moments')
    train(**vars(parser.parse_args()))
