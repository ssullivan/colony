"""Paired paint-only masking on frozen stabilized observations."""
import argparse
from pathlib import Path
import math
import numpy as np
import torch
from .general_control import General,PhaseMemory
from .outer_memory import AngularTrack,FixedMemory,normal_at
from .outer_split import MASKS,MOTION
from .outer_audit import write,angle
from .spin_trial import VisualSteering,TURN,STUDENT,CLOCK,load_timing
from .timing import PaintHistory
from .policy import DT


@torch.inference_mode()
def compare(root,drift=False):
    torch.set_num_threads(1)
    clock=load_timing(CLOCK,VisualSteering(TURN,STUDENT))
    rows=[]
    for index in range(4 if drift else 2):
        data=np.load(root/f'watch{index}.npz')
        seen,truth=data['seen'],data['truth']
        valid=np.isfinite(seen[:,0])
        # Begin after a measured arc, never at a scripted phase.
        start=next(i for i in range(16,len(seen)) if valid[i-16:i].all())
        for duration in MASKS:
            end=start+round(duration/DT)
            next_seen=next(i for i in range(end,len(seen)) if valid[i])
            models=[('reference',PhaseMemory()),('fixed14',FixedMemory()),('uncertainty',AngularTrack())]
            if drift:
                from .slow_memory import DriftTrack
                models.append(('drift',DriftTrack()))
            for name,model in models:
                policy=General(clock,'combined',MOTION)
                policy.memory=model
                history=PaintHistory()
                errors=[]
                covered=[]
                widths=[]
                recovered=None
                before=None
                for i in range(min(next_seen+60,len(seen)-20)):
                    normal=seen[i] if valid[i] and not start<=i<end else None
                    sample=[0.,0.,0.] if normal is None else [abs(normal[1]),abs(normal[2]),1.]
                    x=history.push(torch.tensor(sample,dtype=torch.float32))
                    if i==next_seen and model.rate is not None:
                        before=angle(normal_at(model,DT),truth[i])
                    pred,conf=policy.predict(clock.predict(x.flatten()),sample,1.,normal)
                    if start<=i<end:
                        errors.append(abs(float(pred[0])+truth[i,0]))
                        if isinstance(model,AngularTrack) and model.rate is not None:
                            widths.append(min(360.,math.degrees(3.92*model.sigma())))
                            covered.append(angle(normal_at(model,0.),truth[i])<=math.degrees(1.96*model.sigma()))
                    if i>=next_seen and recovered is None and conf>.5 and model.rate is not None:
                        if angle(normal_at(model,1.),truth[i+20])<25.71:
                            recovered=(i-next_seen)*DT
                rows.append(dict(change=index,mask_s=duration,model=name,mask_mae=np.mean(errors),
                                 pre_sighting_deg=before,reappearance_s=(next_seen-end)*DT,
                                 coverage95=np.mean(covered) if covered else None,recovery_s=recovered,
                                 width95_deg=np.mean(widths) if widths else None))
    write(root/'mask.csv',rows)
    for r in rows:
        if r['mask_s']>=8:
            print(r['change'],r['mask_s'],r['model'],round(r['mask_mae'],3),r['recovery_s'])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('--drift',action='store_true')
    compare(**vars(p.parse_args()))
