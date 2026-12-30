"""Train with scale, bearing, rotation and exposure jitter."""
import argparse
from pathlib import Path
import torch
from torch.nn import functional as F
from .facets import FacetReader


def batch(data, n):
    targets = data['targets']
    device = targets.device
    idx = torch.randint(len(targets), (n,), device=device)
    if 'facing' in data:
        pool = data['facing']
        idx[:n//4] = pool[torch.randint(len(pool),(n//4,),device=device)]
    shape, normal, _ = targets[idx].split([1,3,1], dim=1)
    angle = torch.rand(n, device=device)*torch.pi*2
    c,s = angle.cos(), angle.sin()
    rot = torch.stack([c,-s,s,c],1).reshape(n,2,2)
    scale = torch.empty(n,1,device=device).uniform_(.72,1.30)
    center = torch.empty(n,2,device=device).uniform_(-.40,.40)
    shift = -(rot @ center[:,:,None])*scale[:,:,None]
    matrix = torch.cat([rot*(scale*1.95)[:,:,None],shift],2)/2.6
    grid = F.affine_grid(matrix, (n,1,32,32), align_corners=True)
    pixels = F.grid_sample(data['images'][idx,None],grid,padding_mode='border',align_corners=True)
    pixels += torch.randn(n,1,1,1,device=device)*4
    xy = (rot @ normal[:,1:,None]).squeeze(2)
    return pixels, shape[:,0].long(), torch.cat([center,-scale.log()],1), torch.cat([normal[:,:1],xy],1)


def train(train, dev, out, steps, extra=(), balance=False):
    if out.exists():
        raise FileExistsError(out)
    torch.manual_seed(41022)
    device = 'cuda' if torch.cuda.is_available() else 'cpu'
    data, test = [torch.load(path, map_location=device, weights_only=True) for path in (train,dev)]
    if data['steering'] != test['steering']:
        raise ValueError('Different camera calibrations')
    for path in extra:
        addition = torch.load(path,map_location=device,weights_only=True)
        if addition['steering']!=data['steering']:
            raise ValueError('Different camera calibrations')
        for key in ('images','targets'):
            data[key] = torch.cat([data[key],addition[key]])
        del addition
    if balance:
        shape,face = data['targets'][:,:2].T
        data['facing'] = torch.where((face>.72)&(shape>=2)&(shape<=4))[0]
        if not len(data['facing']):
            raise ValueError('No visible face examples')
    print('Training crops',len(data['targets']),flush=True)
    net = FacetReader().to(device)
    opt = torch.optim.AdamW(net.parameters(),lr=.002)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt,steps)
    for i in range(steps):
        images, shape, box, normal = batch(data,128)
        logits, pred, confidence, direction = net(images)
        visible = (normal[:,0]>.72) & (shape!=5)
        loss = F.cross_entropy(logits,shape) + 35*F.smooth_l1_loss(pred,box,beta=.1)
        loss += F.binary_cross_entropy_with_logits(confidence[:,0],visible.float())
        loss += 12*((direction-normal).square().sum(1)*visible).mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
        scheduler.step()
        if (i+1)%500==0 or i+1==steps:
            net.eval()
            with torch.no_grad():
                images, shape, box, normal = batch(test,2048)
                logits, pred, confidence, direction = net(images)
                error = F.cosine_similarity(direction,normal).clamp(-1,1).acos().rad2deg()
                print(i+1,'accuracy, median center and scale errors, accepted count and median angle')
                for j in range(6):
                    mask = shape==j
                    accepted = mask & (confidence[:,0]>1.)
                    print(j,round(float((logits.argmax(1)[mask]==j).float().mean()),3),
                          (pred-box)[mask].abs().median(0).values.cpu().numpy().round(3),
                          int(accepted.sum()), round(float(error[accepted].median()),1),flush=True)
            net.train()
    torch.save(dict(weights=net.cpu().state_dict(),steering=data['steering']),out)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('train','dev','out'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--steps',type=int,default=4000)
    parser.add_argument('--extra',type=Path,nargs='+',default=[])
    parser.add_argument('--balance',action='store_true')
    train(**vars(parser.parse_args()))
