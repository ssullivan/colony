"""Imitate complete swims from stereo pixels, body readings and motor feedback."""
import argparse
from copy import deepcopy
import json
from pathlib import Path

import torch
from torch.nn import functional as F
from torch.nn.utils.rnn import pad_sequence

from .benchmark import fingerprint
from .imitation import batch, evaluate, load_split, losses
from .pixel_policy import PixelStudent
from .policy import INPUTS


def paired(dataset,cache,index,part,device):
    episodes = load_split(dataset,index,part)
    images = torch.load(cache/(part+'.pt'),map_location='cpu',weights_only=True)
    if images['dataset_sha256']!=fingerprint(dataset/'index.json'):
        raise ValueError('Different action and image splits')
    swims = images['swims']
    if [len(e['x']) for e in episodes]!=[len(s['frames']) for s in swims]:
        raise ValueError('Mismatched episode lengths')
    data = batch(episodes)
    data['x'][...,:64] = 0.
    for key in ('frames','sight'):
        data[key] = pad_sequence([s[key] for s in swims],batch_first=True)
    return {k:v.to(device) for k,v in data.items()}


def sequence(data,count=24,width=32):
    ids = torch.randint(len(data['lengths']),(count,),device=data['x'].device)
    lengths = data['lengths'][ids]
    start = (torch.rand_like(lengths,dtype=torch.float32)*(lengths-width+1).clamp_min(1)).long()
    # Include acquisition and final contact in every batch.
    start[:count//4] = 0
    start[count//4:count//2] = (lengths[count//4:count//2]-width).clamp_min(0)
    ix = start[:,None]+torch.arange(min(width,data['x'].size(1)),device=ids.device)
    block = {k:v[ids[:,None],ix] for k,v in data.items() if k!='lengths'}
    block['lengths'] = block['valid'].sum(1)
    return block


@torch.no_grad()
def assess(net,data):
    net.eval()
    mask = data['valid']
    data['x'][mask] = torch.cat((torch.cat([net.vision(b) for b in data['frames'][mask].split(256)]),
                                 data['x'][mask][:,64:]),1)
    return evaluate(net,data)


def off_center(frames,sight,shift):
    """Shift both views together and estimate the change in visual bearing.

    Shift is in small-image pixels, positive up and right. The correction
    approximates the central part of the project's 85-degree camera.
    """
    images = frames.flatten(0,1).float()
    affine = torch.eye(2,3,device=images.device).repeat(len(images),1,1)
    up,right = shift.flatten(0,1).unbind(-1)
    affine[:,0,2] = -right/16
    affine[:,1,2] = up/16
    grid = F.affine_grid(affine,images.shape,align_corners=False)
    moved = F.grid_sample(images,grid,padding_mode='border',align_corners=False)
    delta = torch.atan(torch.tan(sight[...,:2])+shift/(139.6875/8))-sight[...,:2]
    return moved.view_as(frames),delta


def recovery_loss(net,b,features):
    # A sampled pointing error builds over several exposures. Keep the
    # original motor feedback and regularize only the steering response.
    n,width = features.shape[:2]
    shift = torch.rand(n,1,2,device=features.device)*6-3
    shift = shift*torch.linspace(0.,1.,width,device=features.device)[None,:,None]
    moved,delta = off_center(b['frames'],b['sight'],shift)
    code = net.vision(moved.flatten(0,1)).view_as(features)
    side = b['x'][...,64:]
    predicted = net(torch.cat((code,side),-1))[0][...,:2]
    # Local steering gain in rad/s per radian of image displacement.
    target = (b['target'][...,:2]+2.5*delta).clamp(-1.2,1.2)
    mask = (b['imitate'] & (b['sight'][...,3]>.8) & (b['sight'][...,2]<.32)
            & (b['sight'][...,:2].abs().amax(-1)<.35))
    error = F.smooth_l1_loss(predicted,target,beta=.1,reduction='none').mean(-1)
    return (error*mask).sum()/mask.sum().clamp_min(1)


def train(dataset,cache,out,epochs=20,steps=50,device='cuda',hidden=96,seed=73,recovery=False):
    torch.set_num_threads(3 if device=='cpu' else 1)
    torch.manual_seed(seed)
    accelerator = torch.cuda.get_device_name(device) if torch.device(device).type=='cuda' else 'CPU'
    print(f'Training on {accelerator} with PyTorch {torch.__version__}',flush=True)
    index = json.loads((dataset/'index.json').read_text())
    if tuple(index['inputs'])!=INPUTS or min(epochs,steps,hidden)<=0:
        raise ValueError('Check the observation schema and training parameters')
    out.mkdir(parents=True,exist_ok=False)
    data,dev = (paired(dataset,cache,index,s,device) for s in ('train','dev'))
    net = PixelStudent(hidden).to(device)
    net.normalize_from(data['x'][data['valid']])
    net.scale[:64] = 1.
    opt = torch.optim.AdamW(net.parameters(),lr=.002)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs*steps,eta_min=.0002)
    best = float('inf')
    for epoch in range(epochs):
        net.train()
        for _ in range(steps):
            b = sequence(data)
            features = net.vision(b['frames'].flatten(0,1)).view(*b['x'].shape[:2],64)
            x = torch.cat((features,b['x'][...,64:]),-1)
            actor,critic = losses(net(x),b,x.new_tensor(1.))
            # Train the image encoder to localize the target. No teacher
            # detections or steering commands are supplied at inference.
            visible = b['valid'] & (b['sight'][...,3]>0.)
            error = F.smooth_l1_loss(net.localize(features),b['sight'][...,:2]*5,reduction='none')
            auxiliary = (error.mean(-1)*visible).sum()/visible.sum().clamp_min(1)
            loss = actor+.1*critic+.45*auxiliary
            if recovery:
                loss = loss+2.*recovery_loss(net,b,features)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(),1.)
            opt.step()
            schedule.step()
        report = assess(net,dev)
        score = report['all']['scaled_mae']+report['changes']['scaled_mae']
        print(epoch+1,round(score,6),flush=True)
        if score<best:
            best,weights,selected,validation = score,deepcopy(net.state_dict()),epoch+1,report
    net.load_state_dict(weights)
    meta = dict(schema=1,inputs=INPUTS,world=index['world'],vision=index['vision'],encoder='stereo32',
                dataset_sha256=fingerprint(dataset/'index.json'),architecture=dict(hidden=hidden),
                seed=seed,selected_epoch=selected,epochs=epochs,steps=steps,recovery=recovery,
                device=str(device),accelerator=accelerator,torch_version=str(torch.__version__))
    torch.save(dict(meta,weights=net.cpu().state_dict()),out/'stereo.pt')
    test = assess(net.to(device),paired(dataset,cache,index,'test',device))
    (out/'report.json').write_text(json.dumps(dict(meta,dev=validation,test=test),indent=2,allow_nan=False))
    print('Test',test['changes'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('dataset','cache','out'):
        parser.add_argument(key,type=Path)
    parser.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    parser.add_argument('--epochs',type=int,default=20)
    parser.add_argument('--steps',type=int,default=50)
    parser.add_argument('--recovery',action='store_true',help='Include synthetic off-center stereo sequences')
    train(**vars(parser.parse_args()))
