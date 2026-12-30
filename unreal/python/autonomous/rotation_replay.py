"""Paired forecast comparisons on identical camera measurements after restart."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import numpy as np
import torch

from propulsion_report import events
from .benchmark import fingerprint
from .general_control import General
from .general_trial import weights
from .policy import DT
from .replay import recordings
from .spin_trial import CLOCK,STUDENT,TURN,VisualSteering,load_timing
from .timing import PaintHistory
from .train_adapter import observations


@torch.inference_mode()
def evaluate(root,folder):
    torch.set_num_threads(1)
    clock=load_timing(CLOCK,VisualSteering(TURN,STUDENT))
    labels=events((root/'worker-8.log').read_text(errors='replace'))[0]
    sources={a:weights(a,folder) for a in ('baseline','rotation','retained')}
    calibrated=json.loads(sources['retained'].read_text())['retained']
    forbidden=set(calibrated['training']+calibrated['validation'])
    scores=defaultdict(list)
    for e in recordings(root):
        if e['arm']!='baseline':
            continue
        if e['task']['split']!='dev' or e['family'] in forbidden:
            raise ValueError('Use independent development recordings only')
        controllers={k:General(clock,k,v) for k,v in sources.items()}
        history=PaintHistory()
        curves=defaultdict(list)
        last=-10000
        ages=[]
        for i,(_,sample,forward) in enumerate(observations(e)):
            forecast=clock.predict(history.push(torch.tensor(sample)).flatten())
            normal=e['general'][i][2]
            if normal is not None:
                last=i
            ages.append((i-last)*DT if last>=0 else -1.)
            for arm,model in controllers.items():
                curve,_=model.predict(forecast,sample.tolist(),float(forward),
                                      None if normal is None else np.array(normal))
                curves[arm].append(curve.numpy())
        np.testing.assert_array_equal(np.stack(curves['baseline']),e['timing'][:,6:].numpy())
        truth=np.array([-labels[k][0] for k in e['ack'].tolist()])
        for arm,rows in curves.items():
            for delay in (10,20,40,60):
                err=abs(np.stack(rows)[:-delay,delay//5]-truth[delay:])
                age=np.array(ages[:-delay])
                masks={'all':age>=-1,'before':age<0,'visible':age==0,'short':(age>0)&(age<3),'long':age>=3}
                for bucket,mask in masks.items():
                    if mask.any():
                        scores[f'{arm}/{delay*DT}/{bucket}'].append(float(err[mask].mean()))
    summary={k:dict(swims=len(v),mae=float(np.mean(v))) for k,v in scores.items()}
    data=dict(weights={k:fingerprint(v) for k,v in sources.items()},scores=summary)
    (root/'memory.json').write_text(json.dumps(data,indent=2))
    print({k:round(v['mae'],4) for k,v in summary.items() if '/1.0/' in k})


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('folder',type=Path)
    evaluate(**vars(p.parse_args()))
