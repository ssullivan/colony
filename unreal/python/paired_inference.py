"""Single-camera inference and optional recognition-only evaluation on recorded swims."""
from pathlib import Path
import argparse
import json
import numpy as np
import torch
from torch.nn import functional as F
from binocular import Rig
from paired_detector import Detector, locations, rays
from score_coral import labels
from score_interception import direction


class Recognizer:
    def __init__(self,path,mode):
        if mode not in ('uniform','warped'):
            raise ValueError('Select uniform or warped')
        state=torch.load(path,map_location='cpu',weights_only=True)
        self.net=Detector(state['arm'])
        self.net.load_state_dict(state['state'])
        self.net.eval().requires_grad_(False)
        self.mode=mode
        self.threshold=state['metrics'][mode]['threshold']

    @torch.inference_mode()
    def detect(self,frames):
        """Return calibrated rectilinear pixel indices, scores and acceptance."""
        if frames.ndim!=3 or frames.shape[1:]!=(256,256) or frames.dtype!=np.uint8:
            raise ValueError("Expected a batch of 256-square G8 frames")
        x=torch.tensor(frames,dtype=torch.float32)[:,None]
        x=(F.avg_pool2d(x,2)-150)/40
        logits,_=self.net(x.contiguous(memory_format=torch.channels_last),self.mode)
        score,uv=locations(logits,self.mode=='warped')
        return uv*256-.5,score,score>self.threshold


def recordings(root):
    rig=Rig()
    truth=labels(root)
    rows=[]
    images=[]
    for path in sorted(root.glob('gaze-*-learned.json')):
        trace=json.loads(path.read_text())
        frames=np.load(path.with_suffix('.npy'),mmap_mode='r')
        if len(frames)!=len(trace['diagnostic']):
            raise ValueError('Incomplete trace')
        for frame,row in zip(frames,trace['diagnostic']):
            n,yaw,pitch=truth[row['ack']]
            # Scoring-only cyclopean bearing from the offline logs.
            v=rig.camera(row['pose'],0).numpy().T@direction(np.radians([yaw,pitch]))
            if n>256 or v[0]<=0 or max(abs(v[1:]))*rig.focal>=123.5*v[0]:
                continue
            images.append(frame[0])
            rows.append((trace['seed'],v[0],v[1],-v[2]))
    return np.stack(images),np.array(rows)


def replay(root,models):
    frames,rows=recordings(root)
    results={}
    for path in sorted(models.glob('[ABCDE]-*.pt')):
        model=Recognizer(path,'warped')
        parts=[model.detect(frames[i:i+48]) for i in range(0,len(frames),48)]
        xy,_,accept=(np.concatenate(v) for v in zip(*parts))
        pred=rays((xy+.5)/256)
        score=(pred*rows[:,1:]).sum(1)
        aligned=score>=np.cos(np.radians(4))
        results[path.stem]=dict(n=len(frames),correct=int((aligned&accept).sum()),
            wrong=int((~aligned&accept).sum()),rejected=int((~accept).sum()))
    for arm in 'ABCDE':
        vals=[r['correct']/r['n'] for k,r in results.items() if k.startswith(arm)]
        print(arm,len(frames),np.round(vals,3),round(np.mean(vals),3),flush=True)
    (models/'swims.json').write_text(json.dumps(results,indent=2))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('recordings',type=Path)
    parser.add_argument('models',type=Path)
    args=parser.parse_args()
    torch.set_num_threads(2)
    replay(args.recordings,args.models)
