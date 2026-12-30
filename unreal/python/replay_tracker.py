"""Verify that shadow inference preserves commands on identical recorded sensor streams."""
import argparse
import json
import tempfile
from pathlib import Path
import numpy as np
import torch
from bridge import U32
from eval_fovea import swim, models, Policy
from tracker_control import DEFAULT, Cue
from projection import Vision


class Recording:
    def __init__(self,path):
        self.data = json.loads(path.read_text())
        self.rows = self.data['diagnostic']
        self.eyes = np.load(path.with_suffix('.npy'))
        self.mem = bytearray(256)
        self.optics = (85.,.06,0.)
        self.aim = (0.,0.)
        self.sway = 0.
        self.commands = []

    def frame(self,i):
        row = self.rows[i]
        self.frame_ack = row['ack']
        U32.pack_into(self.mem,136,self.frame_ack)
        self.eye_pose = row['pose']
        return dict(eyes=self.eyes[i],sensors=np.array(row['sensors'],np.float32)), dict(
            distance=row['distance'],hits=self.rows[i-1]['contacts_after'] if i else 0)

    def reset(self,seed):
        assert seed == self.data['seed']
        return self.frame(0)

    def step(self,action):
        self.commands.append([*action,*self.aim,self.sway])
        i = len(self.commands)
        done = i==len(self.rows)
        obs,info = self.frame(min(i,len(self.rows)-1))
        return obs,0,done,False,info


def replay(path,checkpoint,weights):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location='cpu',weights_only=True)
    policy = Policy(Path(ck['nav']),False)
    world = dict(models(ck))['world']
    cue = Cue(weights,Vision(**ck['vision']))
    results = {}
    with tempfile.TemporaryDirectory() as work:
        for arm in ('current','shadow','temporal'):
            env = Recording(path)
            seed = env.data['seed']
            torch.manual_seed(seed)
            np.random.seed(seed)
            trace = Path(work)/'trace.json'
            swim(env,dict(ck,tracker=arm,_cue=cue),policy,world,seed,trace,4)
            results[arm] = np.array(env.commands)
            rows = json.loads(trace.read_text())['diagnostic']
            print(arm,len(rows),'control and wait median/p95',
                  np.percentile([[r['control_ms'],r['tracking']['wait_ms']] for r in rows],[50,95],axis=0))
            if arm=='shadow':
                np.testing.assert_array_equal(results['current'],results[arm])
                scores = [r['tracking']['confidence'] for r in rows]
            if arm=='temporal':
                np.testing.assert_array_equal(scores,[r['tracking']['confidence'] for r in rows])
    print('Exact shadow parity, temporal changes',
          int(np.any(results['temporal']!=results['current'],axis=1).sum()))


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('path',type=Path)
    p.add_argument('checkpoint',type=Path)
    p.add_argument('--weights',type=Path,default=DEFAULT)
    replay(**vars(p.parse_args()))
