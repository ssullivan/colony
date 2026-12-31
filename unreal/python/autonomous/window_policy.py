"""Learn which return of the painted face is reachable from a sensor prefix."""
from pathlib import Path
import numpy as np


def features(state,track,eta):
    R,v,w,m,_ = state
    axis = track.axis
    basis = np.array([axis,[-axis[1],axis[0]]]).T
    delays = np.arange(6)*2*np.pi/track.rate
    t = eta+delays
    def center(dt):
        return track.predict(t+dt)[0][:,1:]
    pos = center(0.)
    vel = (center(.01)-center(-.01))/.02
    accel = (center(.01)+center(-.01)-2*pos)/.0001
    phase = track.phase+eta*track.rate
    # Mean lateral velocity needed from here, and lateral velocity relative
    # to a straight approach. The first coordinate follows the paint.
    residual = vel-pos/t[:,None]
    common = np.r_[track.depth,track.rate,track.frequency,eta,np.sin(phase),
                   axis,abs(axis[0]),R[:,0],v,w,m,v[1:]@basis,R[1:,0]@basis]
    return np.column_stack([delays,delays==0,pos,vel,pos@basis,vel@basis,
                            accel@basis,residual@basis,abs(residual@basis),
                            (pos-t[:,None]*v[1:])@basis,np.tile(common,(6,1))])


def simulate(job):
    from dataclasses import replace
    from .hull_native import Native
    from .hull_plan import proposals
    family,idx,args,track = job
    rng = np.random.default_rng([640131,family,idx])
    eta = args[-1]
    rate = 2*np.pi/rng.uniform(.53,.655)
    tilt = rng.uniform(-np.pi,np.pi)
    axis = np.array([np.cos(tilt),np.sin(tilt)])
    track = replace(track,axis=axis,rate=rate,phase=rng.uniform(-.085,.085)-rate*eta)
    backend = Native()
    scores = []
    for k in range(6):
        it = proposals(*args,backend=backend,rounds=2,track=track,tangent=True,
                       rolling=True,returning=True,turns=k)
        _,first = next(it)
        _,last = list(it)[-1]
        scores.append([first['angle'],last['angle'],last['cost'],last['seconds']])
    return family,features(args[0],track,eta),scores


def score(y):
    angle,cost,seconds = y[:,:,1],y[:,:,2],y[:,:,3]
    return ((angle>180/7).astype(float)+.35*np.minimum(cost,2.)
            +.25*np.clip((angle-20.)/6.,0.,1.)+.06*seconds)


def generate(path,panels,repeats,workers):
    from concurrent.futures import ProcessPoolExecutor
    from .hull_report import recordings, search_inputs
    if path.exists():
        raise FileExistsError(path)
    def jobs():
        seen = set()
        for panel in panels:
            for e in recordings(panel):
                family = e['seed']%(61<<22)
                if family in seen:
                    raise ValueError('Repeated training start')
                seen.add(family)
                i = next(i for i,t in enumerate(e['outer']) if t['mode_sync']=='neural')
                args,track = search_inputs(e,i,True)
                if track is not None:
                    for j in range(repeats):
                        yield family,j,args,track
    rows = []
    with ProcessPoolExecutor(workers) as pool:
        for row in pool.map(simulate,jobs()):
            rows.append(row)
            if len(rows)%40==0:
                print(len(rows),'approaches',flush=True)
    family,x,y = map(np.stack,zip(*rows))
    np.savez(path,family=family,x=x,y=y)


WEIGHTS = Path(__file__).with_name('window38.npz')


def inputs(x,mean,std,context):
    z = np.clip((x-mean)/std,-4.,4.)
    if context:
        z = np.concatenate((z,z[...,:16]-z[...,:16].mean(-2,keepdims=True)),-1)
    return z


class WindowPolicy:
    def __init__(self,path=WEIGHTS,model=None):
        from .benchmark import fingerprint
        self.sha256 = fingerprint(path)
        with np.load(path) as data:
            self.families = set(data['families'])
            self.mean,self.std = data['mean'],data['std']
            self.model = model or str(data['chosen'])
            self.layers = [(data[f'{self.model}_{i}'].T,data[f'{self.model}_{i+1}'])
                           for i in range(0,2 if self.model=='linear' else 6,2)]

    def predict(self,x):
        z = inputs(x,self.mean,self.std,self.model=='context')
        for weight,bias in self.layers[:-1]:
            z = np.tanh(z@weight+bias)
        weight,bias = self.layers[-1]
        return (z@weight+bias)[...,0]

    def choose(self,state,track,eta):
        if track is None or track.rate<=9.5:
            return None
        return int(self.predict(features(state,track,eta)).argmin())


def train(path,dataset,device):
    import torch
    from torch import nn
    if path.exists():
        raise FileExistsError(path)
    with np.load(dataset) as data:
        family,x,y = data['family'],data['x'],data['y']
    families = np.random.default_rng(389).permutation(np.unique(family))
    if len(families)<5:
        raise ValueError('Need five or more distinct start families')
    val = np.isin(family,families[:len(families)//5])
    mean = x[~val].mean((0,1))
    std = np.maximum(x[~val].std((0,1)),.001)
    result = dict(mean=mean,std=std,families=families)
    # Penalize a miss more than the full time range. Keep a margin for
    # errors in the forecast and prefer early contact among safe choices.
    angle,seconds = y[:,:,1],y[:,:,3]
    target = score(y)
    train_y = torch.tensor(target[~val],device=device,dtype=torch.float32)
    best = None
    for name in ('linear','mlp','context'):
        torch.manual_seed(379)
        z = inputs(x,mean,std,name=='context')
        tx = torch.tensor(z[~val],device=device,dtype=torch.float32)
        n = z.shape[-1]
        model = (nn.Linear(n,1) if name=='linear' else
                 nn.Sequential(nn.Linear(n,48),nn.Tanh(),nn.Linear(48,24),nn.Tanh(),nn.Linear(24,1)))
        model.to(device)
        optim = torch.optim.AdamW(model.parameters(),lr=.005,weight_decay=.02)
        for step in range(600 if name=='linear' else 300):
            idx = torch.randint(len(tx),(64,),device=device)
            pred = model(tx[idx]).squeeze(-1)
            residual = pred-train_y[idx]
            loss = residual.square().mean()+.5*(residual-residual.mean(1,keepdim=True)).square().mean()
            optim.zero_grad(set_to_none=True)
            loss.backward()
            optim.step()
        with torch.no_grad():
            output = model(torch.tensor(z[val],device=device,dtype=torch.float32)).squeeze(-1).cpu().numpy()
        ids = np.flatnonzero(val),output.argmin(1)
        hits = int(sum(angle[ids]<=180/7))
        score = target[ids].mean()
        print(name,'held-out',hits,len(ids[0]),'mean loss',round(score,4),'seconds',round(seconds[ids].mean(),3))
        best = min(best or (score,name),(score,name))
        for j,p in enumerate(model.parameters()):
            result[f'{name}_{j}'] = p.detach().cpu().numpy()
        result[f'{name}_hits'] = hits
        result[f'{name}_loss'] = score
    print('first turn',sum(angle[val,0]<=180/7),'chosen',best[1])
    np.savez(path,**result,chosen=best[1])


def evaluate(path,dataset):
    """Recompute model selection on held-out families using the saved CPU weights."""
    import csv
    with np.load(dataset) as data, np.load(WEIGHTS) as weights:
        if not np.array_equal(np.unique(data['family']),np.sort(weights['families'])):
            raise ValueError('Unexpected evaluation families')
        held = weights['families'][:len(weights['families'])//5]
        keep = np.isin(data['family'],held)
        x,y = data['x'][keep],data['y'][keep]
        rows = []
        for name in ('first','linear','mlp','context'):
            choice = (np.zeros(len(x),dtype=int) if name=='first'
                      else WindowPolicy(model=name).predict(x).argmin(1))
            idx = np.arange(len(x)),choice
            selected = y[idx]
            hits = int(np.sum(selected[:,1]<=180/7))
            loss = score(y)[idx].mean()
            if name!='first':
                if hits!=weights[name+'_hits'] or not np.isclose(loss,weights[name+'_loss']):
                    raise ValueError('CPU selection differs from training')
            rows.append(dict(model=name,families=len(held),approaches=len(x),simulated_hits=hits,
                             mean_cost=loss,mean_seconds=selected[:,3].mean(),mean_turns=choice.mean()))
    with path.open('x',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


if __name__=='__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--workers',type=int,default=5)
    parser.add_argument('--repeats',type=int,default=8)
    action = parser.add_mutually_exclusive_group()
    action.add_argument('--train',action='store_true')
    action.add_argument('--evaluate',action='store_true')
    parser.add_argument('--device',default='cuda')
    args = parser.parse_args()
    if args.train or args.evaluate:
        if len(args.panels)!=1:
            parser.error('Supply one simulation dataset')
        if args.train:
            train(args.out,args.panels[0],args.device)
        else:
            evaluate(args.out,args.panels[0])
    else:
        generate(args.out,args.panels,args.repeats,args.workers)
