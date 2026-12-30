"""Same-exposure motion comparisons without changing executed decisions."""
import argparse
from collections import defaultdict
from pathlib import Path
import numpy as np
import torch
from propulsion_report import events
from .outer_audit import worker_log,write
from .replay import recordings
from .spin_trial import CLOCK,TURN,STUDENT,LEAD,VisualSteering,load_timing,load_pursuit,Pace
from .intercept_models import HarmonicMotion,build
from .outer_split import MOTION


@torch.inference_mode()
def check(root):
    torch.set_num_threads(1)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    _,_,labels,_=events(worker_log(root))
    rows=[]
    summary=defaultdict(list)
    for e in recordings(root):
        if e['arm']!='adaptive' or e['task']['mask_s']:
            continue
        pace=Pace(clock,visual.sight,track=True)
        pace.correction=build(clock,'harmonic',MOTION)
        motion=HarmonicMotion(lead)
        keys=e['ack'].tolist()
        pos=np.stack([labels[k] for k in keys])*.01
        images=np.load(e['source'],mmap_mode='c')
        last=-1
        for i,k in enumerate(keys):
            R=motion.observe(e['sensors'][i].numpy())
            sight=pace.observe(images[i],e['x'][i,79:81],float(e['timing'][i,4]),rotation=R)
            _,pred=motion.step(sight,pace)
            if pace.box is not None:
                last=i
            if i<90:
                continue
            for j in (0,2,4,6):
                if i+10*j>=len(keys):
                    continue
                truth=pos[i+10*j,[5,4]]-pos[i,[2,1]]
                old=float(np.linalg.norm(e['motion'][i,:,j].numpy()-motion.origin[[2,1]]-truth))
                new=float(np.linalg.norm(pred[:,j].numpy()-motion.origin[[2,1]]-truth))
                gap=(i-last)*.05
                rows.append(dict(seed=e['seed'],mode=e['task']['mode'],tick=i,gap_s=gap,horizon=j/2,
                                 learned=old,harmonic=new))
                summary[j/2,'hidden' if gap>1 else 'recent'].append([old,new])
    write(root/'motion_models.csv',rows)
    for key,values in sorted(summary.items()):
        print(key,len(values),np.mean(values,axis=0).round(4))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    check(p.parse_args().root)
