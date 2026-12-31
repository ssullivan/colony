"""Distill motor proposals from the synchronous cube pose solver."""
from pathlib import Path
import numpy as np

from .cube_outline import Track


def unpack(d):
    s,t = d['state'],d['track']
    state = s[:9].reshape(3,3),s[9:12],s[12:15],s[15:20],s[20:]
    return state,Track(t[0],t[1:3],*t[3:6],t[6:12].reshape(3,2),0.,0.),t[-1]


def inputs(state,tr,eta):
    R,v,w,m,_ = state
    turns = np.arange(8)
    t = eta+turns*(2*np.pi/tr.rate)
    p = tr.predict(t)[0][:,1:]
    plus = tr.predict(t+.01)[0][:,1:]
    minus = tr.predict(t-.01)[0][:,1:]
    vel = (plus-minus)/.02
    acc = (plus+minus-2*p)/.0001
    axis = tr.axis
    common = np.r_[tr.depth,eta,np.sin(tr.phase+eta*tr.rate),tr.frequency,
                   axis,abs(axis),R[:,0],v,w,m]
    rel = vel-p/t[:,None]
    return np.column_stack([turns,1/t,p,vel,acc,vel@axis,p@axis,rel,rel@axis,
                            np.abs(rel),np.tile(common,(8,1))])


def offset(eta,tr):
    turns = np.arange(8)
    out = np.zeros((8,10))
    out[:,0] = eta+turns*2*np.pi/tr.rate
    out[:,1] = 2.+turns*4.5
    return out


def fit(data,out):
    import torch
    from torch import nn
    rows = []
    for p in sorted(data.glob('*.npz')):
        with np.load(p) as d:
            state,tr,eta = unpack(d)
            y = d['y']
            rows.append((int(d['family']),inputs(state,tr,eta),y[:,0],y[:,2:]-offset(eta,tr)))
    family,x,cost,y = map(np.stack,zip(*rows))
    unique,counts = np.unique(family,return_counts=True)
    if len(unique)!=40 or not np.all(counts==3):
        raise ValueError('Expected 40 complete families of three')
    valid = np.isin(family,np.random.default_rng(9007).permutation(unique)[:8])
    train = ~valid
    mx,sx = x[train].mean((0,1)),x[train].std((0,1)).clip(.001)
    my,sy = y[train].mean((0,1)),y[train].std((0,1)).clip(.001)
    export = dict(mx=mx,sx=sx,my=my,sy=sy,families=unique,validation=np.unique(family[valid]))
    print(torch.cuda.get_device_name(0))
    def tensor(z):
        return torch.as_tensor(z[train],dtype=torch.float32,device='cuda').flatten(0,1)
    X = tensor(((x-mx)/sx).clip(-4,4))
    Y = tensor((y-my)/sy)
    C = tensor(cost)
    for name,width,n,epochs in [('linear',0,1,300),('dense',64,1,230),('multi',96,4,320)]:
        torch.manual_seed(742)
        layers = []
        dim = X.shape[-1]
        if width:
            layers = [nn.Linear(dim,width),nn.Tanh(),nn.Linear(width,width),nn.Tanh()]
            dim = width
        model = nn.Sequential(*layers,nn.Linear(dim,1+10*n)).cuda()
        optimizer = torch.optim.AdamW(model.parameters(),lr=.004)
        for _ in range(epochs):
            pred = model(X)
            mse = (pred[:,1:].view(-1,n,10)-Y[:,None]).square().mean(-1)
            best = mse.min(-1).values
            loss = ((pred[:,0]-C)**2).mean()*3+((best+.04*mse.mean(1))*(1.7-C)).mean()
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        print(name,float(loss.detach()))
        for i,layer in enumerate(model[::2]):
            export[name+'w'+str(i)] = layer.weight.detach().cpu().numpy()
            export[name+'b'+str(i)] = layer.bias.detach().cpu().numpy()
    if out.exists():
        raise FileExistsError(out)
    np.savez(out,**export)


def predict(data,state,tr,eta,name):
    x = ((inputs(state,tr,eta)-data['mx'])/data['sx']).clip(-4,4)
    for i in range(1 if name=='linear' else 3):
        if i:
            x = np.tanh(x)
        x = x@data[name+'w'+str(i)].T+data[name+'b'+str(i)]
    return x[:,0], x[:,1:].reshape(8,-1,10)*data['sy']+data['my']+offset(eta,tr)[:,None]


class Ranker:
    """Order the solver calls, retaining its physical collision checks."""
    def __init__(self,path=Path(__file__).with_name('pose40.npz')):
        import hashlib
        self.sha256 = hashlib.sha256(path.read_bytes()).hexdigest()
        with np.load(path) as data:
            self.net = dict(data)
        self.families = set(self.net['families'])

    def choose(self,b,state,tr,eta):
        from .pose_study import pool,shoot
        order = predict(self.net,state,tr,eta,'dense')[0].argsort().tolist()
        poses = pool(b,tr.axis)
        best = None
        checks = 0
        for k in order+[8,9,10,11]:
            candidate = shoot(b,state,tr,eta,k,poses)
            checks += 1
            if best is None or candidate[0]<best[0]:
                best,turn = candidate,k
            if best[1]<=180/7 and (best[0]<=.85 or checks>=8):
                break
        cost,angle,cmd,params,seconds = best
        return cmd,dict(cost=cost,angle=angle,params=params.tolist(),seconds=seconds,
                        delay_s=turn*2*np.pi/tr.rate,turns=turn,checks=checks)


if __name__=='__main__':
    import sys
    fit(*map(Path,sys.argv[1:]))
