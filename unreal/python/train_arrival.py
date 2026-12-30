"""Offline continuation from a physical contact checkpoint and adaptive swims."""
import argparse
import copy
import json
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F

from arrival import ArrivalNet,encounters,PARENTS,VERSION,DT
from course_hold import body_hash
from physical_intercept import load_contact
from propulsion_report import events,first_touches
from intercept_motion import Pulse


def examples(root,rng,meta):
    spec = json.loads((root/'experiment.json').read_text())
    if not spec.get('surge') or spec.get('arrival'):
        raise ValueError('Expected recorded adaptive propulsion reference swims')
    parents = {k:spec[k] for k in PARENTS}
    if parents!=meta.setdefault('parents',parents):
        raise ValueError('Different training controllers')
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,labels,radii = events(log)
    touches = first_touches(log)
    for j,(seed,path,shape,*_) in enumerate(spec['tasks']):
        # Keep each seed and its open/reef variants on the same side.
        validation = j>=4 if spec['rotating'] else path in ('fast_decelerate','fast_loop')
        meta['validation' if validation else 'training'].add(seed)
        for arm in ('M','D') if spec['rotating'] else ('B','D'):
            rows = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
            hit = next((i for i,r in enumerate(rows) if r['ack'] in touches),None)
            end = len(rows) if hit is None else hit+1
            # The last command's result can be used as a label, never as an input at that tick.
            acks = [row['ack'] for row in rows[:end]]
            acks.append(acks[-1]+2)
            xyz = np.stack([labels[k] for k in acks])/100.
            body = np.array([r['position'] for r in rows[:end]])
            if len(body)<2:
                continue
            body = np.vstack((body,2*body[-1]-body[-2]))
            pulse = Pulse()
            timed = path in ('pulse','medium')
            stationary = timed or spec['rotating']
            for i,row in enumerate(rows[:end]):
                p = row['prediction']
                if timed and 'observed_radius' in p:
                    pulse.observe(p['time'],p['observed_radius'],p['confidence'])
                if ('position' not in p or p['age']>.55 or i%2 or
                        not stationary and not p.get('target_knots')):
                    continue
                h = min(50,end-i)
                if h<4 or np.linalg.norm(p['position']-body[i])>4.2:
                    continue
                t = DT*np.arange(1,h+1)
                base = np.array(p['position'])-body[i]
                target = np.broadcast_to(base,(h,3)).copy()
                if not stationary:
                    knots = np.vstack((p['position'],p['target_knots']))-body[i]
                    target = np.stack([np.interp(t,np.arange(11)*.25,u) for u in knots.T],1)
                radius = p['radius']
                if timed and pulse.period and pulse.quality>.2:
                    radius = np.clip(pulse.center+pulse.amplitude*np.sin(
                            2*np.pi*(p['time']+t)/pulse.period+pulse.phase),.1,.6)
                # The observed odometry segment is one candidate path. Generate
                # neighboring advances, glides and turns with smooth offsets.
                offsets = rng.normal(size=(16,1,3))*[.42,.32,.32]
                offsets[0] = 0.
                shifts = offsets*np.minimum(t,1.5)[None,:,None]**1.5
                paths = body[i+1:i+1+h]-body[i]+shifts
                sigma = np.sqrt(sum(p['variance']))
                ring = bool(p.get('ring',False)) and not stationary
                x,_,_ = encounters(paths,target,radius,ring,p['age'],sigma)
                # Counterfactual labels come only from the offline side of the
                # split. Use the measured first event for the unmodified path.
                actual = xyz[i+1:i+1+h]
                actual_fish = actual[:,:3]-xyz[i,:3]+shifts
                actual_target = actual[:,3:]-xyz[i,:3]
                actual_size = .425
                if timed:
                    actual_size = np.array([radii[k][0] for k in acks[i+1:i+1+h]])*.01
                truth,_,_ = encounters(actual_fish,actual_target,actual_size,shape==193,0.,0.)
                positive = truth[:,13].copy()
                true_eta = truth[:,9].copy()
                positive[0] = 0.
                if hit is not None and hit+1-i<=h:
                    positive[0] = 1.
                    true_eta[0] = (hit+1-i)*DT
                # Vary the requested window independently of the trajectory.
                # Wide windows represent visible cap alignment, narrow ones
                # represent a pulse. Scoring in Unreal remains exact.
                width = rng.uniform(.04,.28,len(x))
                delay = width*rng.normal(0,1.8,len(x))
                error = true_eta-x[:,9]
                utility = np.exp(-.5*((delay-error)/width)**2)
                yield validation,x,np.stack([positive,error,delay,width,utility],1)


def train(out,contact,roots,resume=None,epochs=32):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(2)
    torch.manual_seed(913)
    rng = np.random.default_rng(913)
    meta = dict(version=VERSION,training=set(),validation=set(),roots=[r.name for r in roots])
    groups = ([],[])
    for root in roots:
        for valid,x,y in examples(root,rng,meta):
            groups[valid].append(np.column_stack((x,y)))
    if not all(groups) or meta['training'] & meta['validation']:
        raise ValueError('Need nonoverlapping training and validation cases')
    if meta['parents']['contact']!=body_hash(contact):
        raise ValueError('Mismatched physical contact model')
    fit,test = [torch.from_numpy(np.concatenate(group).astype('f')) for group in groups]
    model = ArrivalNet()
    model.surface.load_state_dict(load_contact(contact)[0].net.surface.state_dict())
    if resume:
        state = torch.load(resume,map_location='cpu',weights_only=True)
        old = state['meta']
        if (old['version']!=VERSION or old['parents']!=meta['parents'] or
                set(old['validation']) & meta['training'] or set(old['training']) & meta['validation']):
            raise ValueError('Incompatible arrival checkpoint or split')
        for part in ('training','validation'):
            meta[part].update(old[part])
        meta['resume'] = body_hash(resume)
        model.load_state_dict(state['weights'])
    for part in ('training','validation'):
        meta[part] = sorted(meta[part])
    meta.update(train_rows=len(fit),validation_rows=len(test),epochs=epochs)
    opt = torch.optim.AdamW(model.parameters(),lr=.003,weight_decay=.005)
    def objective(batch):
        x = batch[:,:14]
        hit,error,delay,width,u = batch[:,14:].unbind(1)
        odds,offset = model(x)
        value = model.utility(x,offset,delay,width)
        bce = F.binary_cross_entropy_with_logits(odds,hit)
        time = F.smooth_l1_loss(offset,error,reduction='none',beta=.05)
        quality = F.binary_cross_entropy_with_logits(value,u,reduction='none')
        clock,window = [(hit*a).sum()/hit.sum().clamp_min(1.) for a in (time,quality)]
        return bce+2*clock+window,bce,clock,window
    def evaluate():
        with torch.no_grad():
            return {k:float(v) for k,v in zip(('loss','contact_bce','time_huber','window_bce'),objective(test))}
    best = meta['initial'] = evaluate()
    epoch = 0
    weights = copy.deepcopy(model.state_dict())
    for k in range(epochs):
        for batch in torch.randperm(len(fit)).split(512):
            loss = objective(fit[batch])[0]
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
            opt.step()
        stats = evaluate()
        if stats['loss']<best['loss']:
            epoch,best,weights = k+1,stats,copy.deepcopy(model.state_dict())
        if k%8==7:
            print(k+1,stats,flush=True)
    meta.update(best=best,epoch=epoch)
    out.parent.mkdir(exist_ok=True,parents=True)
    torch.save(dict(weights=weights,meta=meta),out)
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2))
    print(meta['train_rows'],meta['validation_rows'],meta['initial'],epoch,best)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('contact',type=Path)
    p.add_argument('roots',type=Path,nargs='+')
    p.add_argument('--resume',type=Path)
    p.add_argument('--epochs',type=int,default=32)
    train(**vars(p.parse_args()))
