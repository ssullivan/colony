"""Compare causal sinusoidal paint extrapolation with the learned direction head."""
import argparse
from pathlib import Path

import torch
from torch.nn import functional as F

from .policy import DT
from .swim_memory import load,partition


def extrapolate(x,seconds,window=80):
    """Fit a 3-D sinusoid to recent valid normals at the current visual rate."""
    rate = x[:,55]
    history = F.pad(x[:,64:67],(0,0,window-1,0)).unfold(0,window,1)
    observed = history.square().sum(1)>.25
    ages = torch.arange(1-window,1,device=x.device,dtype=x.dtype)*DT
    phase = rate[:,None]*ages
    c,s = phase.cos()*observed,phase.sin()*observed
    aa = c.square().sum(1)+.001
    bb = s.square().sum(1)+.001
    ab = (c*s).sum(1)
    det = aa*bb-ab.square()
    target = rate*seconds
    # Solve the two normal equations and evaluate the requested phase.
    a = (target.cos()*bb-target.sin()*ab)/det
    b = (target.sin()*aa-target.cos()*ab)/det
    pred = (history*(a[:,None]*c+b[:,None]*s)[:,None]).sum(2)
    valid = ((rate>0)&(observed.sum(1)>=4)&(det>.02*(aa+bb).square())
             &(pred.norm(dim=1)>.5)&(pred.norm(dim=1)<1.5))
    # Torus sectors rotate in the YZ plane. The tracker supplies the
    # current unit vector and signed angular speed in that same plane.
    y,z,omega = x[:,61:64].unbind(1)
    turn = omega*seconds
    ring = torch.stack((torch.zeros_like(y),y*turn.cos()-z*turn.sin(),
                        z*turn.cos()+y*turn.sin()),1)
    has_ring = (y.square()+z.square()>.25)&(omega.abs()>.01)
    return F.normalize(torch.where(has_ring[:,None],ring,pred),dim=1),valid|has_ring


def degrees(pred,truth):
    return F.cosine_similarity(pred,truth,dim=-1).clamp(-1.,1.).acos().rad2deg()


@torch.inference_mode()
def evaluate(source,checkpoint):
    torch.set_num_threads(1)
    _,test = partition(torch.load(source,weights_only=True,map_location='cpu'))
    model = load(checkpoint,True)
    for seconds,base,label in ((.5,5,9),(1.,10,15)):
        errors,coverage = [],[]
        for row in test:
            x,y = row['x'].float(),row['y'].float()
            valid = y[:,label+3].bool()
            if not valid.any():
                continue
            learned = model(x[None])[1][0,:,base:base+3]
            forecast,ready = extrapolate(x,seconds)
            combined = torch.where(ready[:,None],forecast,learned)
            truth = y[valid,label:label+3]
            errors.append(torch.stack([degrees(pred[valid],truth).mean()
                                       for pred in (learned,combined)]))
            coverage.append(ready[valid].float().mean())
        print(seconds,len(errors),'swims, mean degrees learned / hybrid',
              torch.stack(errors).mean(0).tolist(),'coverage',float(torch.stack(coverage).mean()))


@torch.inference_mode()
def contacts(manifest,checkpoint,out,clock=None):
    """Score the first forecast at the trained horizon against actual contact."""
    import json
    import numpy as np
    from propulsion_report import events
    from .outer_audit import clocks,worker_log,write
    from .replay import recordings
    from .swim_memory import sequence
    from .contact_clock import restore
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    model = load(checkpoint,True)
    predict = restore(clock,model.sha256) if clock else None
    test = (1.1,6.8,22.1)
    panels = sorted({r['panel'] for r in json.loads(manifest.read_text()) if r['period'] in test})
    rows = []
    for name in panels:
        path = manifest.parent/name
        log = worker_log(path)
        patches = events(log)[1]
        frames,times = clocks(log)
        with torch.serialization.safe_globals([np._core.multiarray.scalar,np.dtype,
                np.dtypes.Float64DType,np.dtypes.Float32DType,np.dtypes.Int64DType]):
            swims = recordings(path)
        for e in swims:
            if not e['task'].get('shape_panel') or e['terminal']=='timeout' or e['task']['spin'][0] not in test:
                continue
            x = sequence(e)
            aux = model(x[None])[1][0]
            eta = aux[:,2].expm1().clamp(0.,10.)
            candidates = (eta<=(predict.horizon if predict else 1.)).nonzero()
            row = dict(panel=name,seed=e['seed'],period=e['task']['spin'][0],
                       shape=e['task']['lesson'],hit=int(e['terminal']=='paint'))
            rows.append(row)
            if len(candidates)==0:
                continue
            i = int(candidates[0])
            learned = aux[i,10:13]
            forecast,ready = extrapolate(x[:i+1],eta[i])
            fixed,_ = extrapolate(x[:i+1],1.)
            if predict:
                adjusted = predict(x[:i+1],eta[i])
                corrected,_ = extrapolate(x[:i+1],adjusted)
            # Only the evaluation below may use the contact timestamp or
            # the painted direction sampled by the collision callback.
            k = int(e['ack'][-1])
            mark = torch.as_tensor(patches[k][-3:],dtype=torch.float32)
            actual = times[k]-frames[int(e['ack'][i])][0]
            oracle,_ = extrapolate(x[:i+1],actual)
            def error(v):
                return round(float(degrees(v,mark)),4)
            row.update(tick=i,estimate_s=float(eta[i]),actual_s=actual,ready=int(ready[-1]),
                       learned_deg=error(learned),fixed_deg=error(fixed[-1] if ready[-1] else learned),
                       predicted_deg=error(forecast[-1] if ready[-1] else learned),
                       oracle_time_deg=error(oracle[-1] if ready[-1] else learned))
            if predict:
                row.update(adjusted_s=float(adjusted),
                           adjusted_deg=error(corrected[-1] if ready[-1] else learned))
    write(out,rows)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('checkpoint',type=Path)
    parser.add_argument('--contacts',type=Path,help='Use the original panel manifest as source')
    parser.add_argument('--clock',type=Path)
    args = parser.parse_args()
    if args.contacts:
        contacts(args.source,args.checkpoint,args.contacts,args.clock)
    else:
        evaluate(args.source,args.checkpoint)
