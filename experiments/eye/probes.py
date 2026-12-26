"""Offline diagnostic readers. No labels, gradients or fitted models return to Colony."""
import json, sys
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(1)
base, seed = Path(sys.argv[1]), int(sys.argv[2])
torch.manual_seed(seed)
x = torch.from_numpy(np.fromfile(base / f'{seed}.floats', '<f4').reshape(960, 11008))
info, pre, direct, space = x[:, :8], x[:, 8:32], x[:, 32:56], x[:, 56:88]
banks = x[:, 88:].reshape(-1, 2, 5460)
patch = banks[:, :, :5120].reshape(-1, 2, 5, 32, 32)
ids, values = banks[:, :, 5120:5284].long(), banks[:, :, 5284:5448]
sparse = torch.zeros(len(x), 2, 8192).scatter_add_(2, ids, values)
proj = banks[:, :, -12:].transpose(1, 2).flatten(1)
packed = torch.from_numpy(np.fromfile(base / f'{seed}.eyes', 'u1').reshape(len(x), 2, -1))
pixels = (packed if packed.shape[-1]==65536 else
          torch.stack((packed >> 4, packed & 15), dim=-1)).reshape(len(x), 2, 256, 256)
assert torch.allclose(pre.tanh(), direct, atol=1e-6)
kind = info[:, 0].long()
target = torch.cat((F.one_hot(kind, 5).float(), info[:, 1:2]/12, (info[:, 2:3]-40)/18), dim=1)
target[kind == 4, 5:] = 0
test = info[:, 7] >= 64
train = ~test
assert len(set(info[train, 7].tolist()) & set(info[test, 7].tolist())) == 0
visible = (pixels.reshape(-1,5,2,2,256,256) != pixels.reshape(-1,5,2,2,256,256)[:,4:]).flatten(3).any(3).flatten()
valid = test & visible
present = test & (kind < 4)
empty = test & (kind == 4)
metrics = {}

def mean(t):
    return t.float().mean().item()

def score(pred):
    labels = pred[:, :4].argmax(1)
    hit = labels == kind
    def balanced(mask):
        return sum(mean(hit[mask & (kind == i)]) for i in range(4))/4
    return dict(identity=balanced(valid), bright=balanced(valid & (info[:,4]==0)),
                dim=balanced(valid & (info[:,4]==1)), cover=balanced(valid & (info[:,5]==1)),
                clear=balanced(valid & (info[:,5]==0)),
                presence=(mean(pred[present,4]<.5)+mean(pred[empty,4]>=.5))/2,
                bearing=mean((pred[valid,5]*12-info[valid,1]).abs()),
                range=(pred[valid,6]*18+40-info[valid,2]).abs().median().item())

def ridge(K, mask, y):
    rows = K[:,mask].double()
    A = rows[mask]
    A.diagonal().add_(.1)
    return (rows @ torch.linalg.solve(A, y[mask].double())).float()

def probe(name, v, nonlinear=False, extra=False):
    z = v.flatten(1).float()
    z = z[:, z.abs().amax(0)>0]
    z -= z[train].mean(0)
    K = z @ z.T
    K /= K.diagonal()[train].mean().clamp_min(1e-16)
    def report(label,k):
        out = score(ridge(k+1,train,target))
        diff = k[1::2,1::2]+k[::2,::2]-k[1::2,::2]-k[::2,1::2]
        moving = (kind[::2]<4) & visible[::2] & visible[1::2]
        y = info[::2,3]
        guess = ridge(diff+1,train[::2] & moving,y)
        mask = test[::2] & moving
        out['motion'] = mean((guess[mask]>0)==(y[mask]>0))
        metrics[label]=out
    report(name,K)
    if nonlinear:
        d=K.diagonal()
        report(name+'RBF',torch.exp(K-.5*(d[:,None]+d)))
    if extra:
        metrics[name+'Half']=score(ridge(K+1,info[:,7]<32,target))
        # Shuffle the five object labels independently inside each training scene.
        y=target.clone()
        for j in range(0,640,10):
            y[j:j+10]=target[j:j+10].view(5,2,7)[torch.randperm(5)].flatten(0,1)
        metrics[name+'Shuffle']=score(ridge(K+1,train,y))

if '--replay' in sys.argv:
    for mode, baseline in [('normal',direct),('sparse',proj.tanh()),('both',(pre+proj).tanh())]:
        birth, trained = torch.from_numpy(np.fromfile(base / f'{seed}.{mode}','<f4').reshape(2,960,24))
        assert torch.allclose(birth,baseline,atol=1e-6)
        probe(mode+'Post',trained,True)
        metrics[mode+'Post']['drift']=mean((trained-birth).abs())
    print(json.dumps(metrics,allow_nan=False))
    sys.exit()

probe('pixels',pixels,True)
probe('brightness',patch[:,:,0])
probe('detail',patch,True,True)
probe('kenyon',sparse,True)
probe('pre',pre)
probe('direct',direct,True,True)
probe('sparse',proj.tanh(),True)
probe('both',(pre+proj).tanh(),True)
probe('workspace',space,True)
pair=direct.view(-1,12,2)
for label,v in [('left',pair[:,:,0]),('right',pair[:,:,1]),('duplicate',pair[:,:,[0,0]]),
                ('swapped',pair.flip(-1)),('mismatch',torch.stack((pair[:,:,0],pair[:,:,1].reshape(-1,2,12).flip(1).reshape(-1,12)),2))]:
    probe(label,v)
# Additional intervention. Train paired, then corrupt only the test eye.
for name,other in [('Swap',pair.flip(-1)),('Duplicate',pair[:,:,[0,0]]),('Late',torch.stack(
        (pair[:,:,0],pair[:,:,1].reshape(-1,2,12).flip(1).reshape(-1,12)),2))]:
    z=pair.clone()
    z[test]=other[test]
    probe('test'+name,z)

# Compare small readouts trained with identical external supervision.
# These are capacity tests. Only the separate lives experiment trains from
# the fish's own next observation and measures swimming in the aquarium.
class Encoder(nn.Module):
    def __init__(self, name):
        super().__init__()
        self.name=name
        w={'wide24':24,'wide48':48,'regional12':12,'regional48':48,'conv':64,'attention':64}.get(name,12)
        if name.startswith(('conv','attention')):
            self.conv=nn.Sequential(nn.Conv2d(5,8,3,stride=2,padding=1),nn.SiLU(),
                                    nn.Conv2d(8,12,3,stride=2,padding=1),nn.SiLU())
            if name.startswith('attention'):
                self.gate=nn.Conv2d(12,1,1)
            self.linear=nn.Linear(12*8*8,w)
        elif name.startswith('regional'):
            self.linear=nn.Linear(5*16*16,w//4)
        elif name.startswith('factor'):
            self.spatial=nn.Parameter(torch.randn(12,1024)*.02)
            self.mix=nn.Parameter(torch.randn(12,4)*.4)
        elif name!='mb':
            self.linear=nn.Linear(5120,w)
        if name in ('mb','parallel','factorMB'):
            self.readout=nn.Linear(8192,w,bias=False)
        self.head=nn.Linear(2*w,7)

    def forward(self,idx):
        name=self.name
        z=patch[idx].flatten(0,1)*60
        if name.startswith(('conv','attention')):
            h=self.conv(z)
            if name.startswith('attention'):
                h=h*(self.gate(h).flatten(2).softmax(-1)*64).view(-1,1,8,8)
            out=self.linear(h.flatten(1))
        elif name.startswith('regional'):
            regions=z.reshape(-1,5,2,16,2,16).permute(0,2,4,1,3,5)
            out=self.linear(regions.reshape(len(z),4,-1)).flatten(1)
        elif name.startswith('factor'):
            weights=torch.cat((torch.ones(12,1),self.mix),1)[:,:,None]*self.spatial[:,None,:]
            out=F.linear(z.flatten(1),weights.flatten(1))
        elif name!='mb':
            out=self.linear(z.flatten(1))
        if name in ('mb','parallel','factorMB'):
            mb=self.readout(sparse[idx].flatten(0,1)*8)
            out=mb if name=='mb' else mb+out
        return self.head(out.tanh().view(len(idx),-1))

batches=torch.randint(640,(120,64))
for name in ['factor','factorMB','dense12','mb','parallel','conv12','attention12','wide24','wide48','regional12','regional48','conv','attention']:
    torch.manual_seed(seed)
    net=Encoder(name)
    opt=torch.optim.AdamW(net.parameters(),lr=.003)
    for idx in batches:
        pred=net(idx)
        loss=F.cross_entropy(pred[:,:5],kind[idx])+F.mse_loss(pred[:,5:],target[idx,5:])
        opt.zero_grad()
        loss.backward()
        opt.step()
    with torch.no_grad():
        pred=net(torch.arange(len(x)))
        pred[:,:5]=pred[:,:5].softmax(1)
        metrics[name]=score(pred)
        metrics[name]['parameters']=sum(p.numel() for p in net.parameters())
print(json.dumps(dict(seed=seed,visible=int(valid.sum()),metrics=metrics),allow_nan=False))
