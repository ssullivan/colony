"""Replay real sensor frames through the complete evaluation loop, without Unreal."""
import argparse
import cProfile
import json
import pstats
import struct
from pathlib import Path

import numpy as np
import torch

from eval_fovea import swim, models, Policy
from interceptor import configure


class Recording:
    def __init__(self,path):
        self.data = json.loads(path.read_text())
        self.frames = np.load(path.with_suffix('.npy'))
        self.rows = self.data['diagnostic']
        if not self.rows or len(self.frames) != len(self.rows):
            raise ValueError('Expected one stereo pair per decision')
        self.mem = bytearray(140)
        self.optics = (85.,float(np.float32(.06)),0.)
        self.aim = (0.,0.)
        self.sway = 0.
        self.actions = []

    def get(self,i):
        row = self.rows[i]
        self.frame_ack = row['ack']
        struct.pack_into('<I',self.mem,136,self.frame_ack)
        self.eye_pose = tuple(row['pose'])
        return dict(eyes=self.frames[i],sensors=np.asarray(row['sensors'],np.float32)),dict(
            distance=row['distance'],hits=self.rows[i-1]['contacts_after'] if i else 0)

    def reset(self,seed):
        self.actions.clear()
        self.aim = (0.,0.)
        self.sway = 0.
        return self.get(0)

    def step(self,action):
        self.actions.append((list(map(float,action)),list(map(float,self.aim)),float(self.sway)))
        i = len(self.actions)
        obs,info = self.get(min(i,len(self.rows)-1))
        info['hits'] = self.rows[i-1]['contacts_after']
        return obs,0.,i==len(self.rows),False,info


def run(path,out,profile=False,compare=None,cuda_detector=False):
    torch.set_num_threads(1)
    env = Recording(path)
    trial = json.loads((path.parent/'trial.json').read_text())
    before = 'current' in path.name
    if trial.get('factorial'):
        weights = trial['baseline']
    else:
        weights = trial['baseline'] if before else (trial.get('candidate_checkpoint') or next(k for k in trial['files'] if k.endswith('latest.pt') and k!=trial['baseline']))
    ck = torch.load(weights,map_location='cpu',weights_only=True)
    ck.update(glide=trial.get('baseline_glide' if before else 'glide',False),tracker='current',_touch=trial['target_path'] in ('pulse','medium','mediumslow','fixed'),
              _beacon=env.data['beacon'])
    if trial.get('factorial'):
        from swim_timing import variant
        ck['rim_state'] = variant(ck['rim_state'],path.stem.split('-')[-1])
    if not before or (trial.get("attention_modes") and trial["attention_modes"][0]):
        ck['_interception'] = configure(ck['rim_state'],trial['objective'],trial['size'])
    if cuda_detector:
        if before or not torch.cuda.is_available():
            raise ValueError('Use a candidate recording with CUDA-capable PyTorch')
        # Isolate this numerical experiment from the live evaluation and
        # training entry points. Never use its actions to drive the fish.
        import interceptor
        from unittest.mock import patch
        detector = ck['_interception'][0].cuda()
        pinned = torch.empty((2,256,256),dtype=torch.uint8,pin_memory=True)
        def cuda_peaks(self,eyes):
            pinned.copy_(torch.as_tensor(eyes))
            pair = pinned.to('cuda',non_blocking=True)
            return interceptor.peaks(detector(interceptor.prepare(pair))).cpu().numpy()
        experiment = patch.object(interceptor.Interceptor,'detect',cuda_peaks)
    else:
        from contextlib import nullcontext
        experiment = nullcontext()
    policy = Policy(Path(ck['nav']),False)
    model = dict(models(ck))['world']
    seed = env.data['seed']
    torch.manual_seed(seed)
    np.random.seed(seed)
    if profile:
        profiler = cProfile.Profile()
        profiler.enable()
    with experiment:
        swim(env,ck,policy,model,seed,out,stage=4,capture=False)
    if profile:
        profiler.disable()
        profiler.dump_stats(str(out.with_suffix('.prof')))
        pstats.Stats(profiler).strip_dirs().sort_stats('cumtime').print_stats(40)
    rows = json.loads(out.read_text())['diagnostic']
    assert len(rows)==len(env.rows)
    out.with_suffix('.actions').write_text(json.dumps(env.actions))
    ms = np.array([row['control_ms'] for row in rows])
    print('ms p50 p95 p99',np.round(np.percentile(ms,[50,95,99]),2),'refresh',round(np.percentile(ms[::3],95),2))
    print('original action mismatches',sum(a['action']!=b['action'] for a,b in zip(rows,env.rows)))
    if compare:
        prev = json.loads(compare.read_text())['diagnostic']
        assert len(rows)==len(prev)
        assert out.with_suffix('.actions').read_bytes()==compare.with_suffix('.actions').read_bytes()
        for i,(a,b) in enumerate(zip(rows,prev)):
            for record in (a,b):
                for key in ('planning_ms','control_ms','cycle_ms','observation_clock','command_clock'):
                    record.pop(key,None)
                if record.get('reef'):
                    record['reef'].pop('ms',None)
                for key in list(record['tracking']):
                    if key.endswith('_ms'):
                        del record['tracking'][key]
            assert a==b,(i,[k for k in a if a[k]!=b[k]])
        print('Matched',len(rows),'command, gaze, fin and diagnostic records')


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('path',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--profile',action='store_true')
    p.add_argument('--cuda-detector',action='store_true')
    p.add_argument('--compare',type=Path)
    run(**vars(p.parse_args()))
