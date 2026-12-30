"""Replay the estimates from sensor and command histories. Labels stay offline."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
import numpy as np
import torch

from course_hold import body_hash
from envelope import Envelope
from pilot import Pilot
from propulsion_report import events,first_touches
from surge import restore


def replay(pilot,policy,rows):
    pilot.reset()
    estimate = Envelope(pilot,policy)
    for row in rows:
        sensors = np.array(row['sensors'],np.float32)
        estimate.observe(sensors)
        expected = row['capability']
        actual = estimate.stats()
        for key in ('full_mps','scale','strength','current_mps','confidence','cruise_mps',
                    'delay_ms','speed','side_flow','stop_m','glide_m','reverse_s'):
            if expected[key]!=actual[key] and (expected[key] is None or actual[key] is None or
                                              abs(expected[key]-actual[key])>1.e-6):
                raise ValueError(f"Sensor replay mismatch at {row['ack']} for {key}")
        estimate.sent(row['action'][0],row['fin'])
        yield estimate.track.R[:,0].copy()


def reference(position,forward,config):
    drag,power,*_ = config
    field = np.array([4*np.sin(position[2]/300),5*np.cos(position[0]/500),0.])
    flow = forward@(field+config[2:5])*.01
    return flow+(np.sqrt(.55**2+4*.7*2.1*power/drag)-.55)/1.4


@torch.inference_mode()
def audit(folder,checkpoint,weights):
    torch.set_num_threads(1)
    spec = json.loads((folder/'experiment.json').read_text())
    if body_hash(checkpoint)!=spec['source'] or body_hash(weights)!=spec['surge']:
        raise ValueError('Wrong source weights')
    body = torch.load(checkpoint,map_location='cpu',weights_only=True)['body']
    pilot,policy = Pilot(body),restore(weights,body)
    text = (folder/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,labels,_ = events(text)
    touches = first_touches(text)
    groups = defaultdict(list)
    for idx,(seed,path,shape,_,before,after) in enumerate(spec['tasks']):
        for arm in spec['order'][idx%len(spec['order'])]:
            data = json.loads((folder/f'{seed}-{arm}.json').read_text())
            rows = data['diagnostic']
            # Reconstruct all frames, even those after the first contact.
            axes = list(replay(pilot,policy if arm in 'BDMTVH' or arm in spec.get('arms',{}) else None,rows))
            for tick,(r,axis) in enumerate(zip(rows,axes)):
                k = r['ack']
                e = r['capability']
                cfg = after if after and tick>spec['change_tick'] else before
                top = reference(labels[k][:3],axis,cfg)
                err = abs(e['full_mps']/top-1.)*100
                groups[arm].append((err,e['confidence'],tick,e['delay_ms']==50*cfg[-1]))
                if k in touches:
                    break
    results = {}
    for name,records in groups.items():
        err,conf,tick,lag = np.array(records).T
        mask = tick>=10
        results[name] = dict(ticks=len(err),median_relative_pct=np.median(err[mask]),
                             mean_relative_pct=np.mean(err[mask]),p95_relative_pct=np.percentile(err[mask],95),
                             within_five_pct=np.mean(err[mask]<5)*100,delay_correct_pct=np.mean(lag[mask])*100,
                             confident_wrong_pct=np.mean((err[mask]>=5)&(conf[mask]>=.75))*100)
    return results


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for arg in ('folder','checkpoint','weights'):
        parser.add_argument(arg,type=Path)
    args = parser.parse_args()
    results = audit(**vars(args))
    output = json.dumps(results,indent=2,allow_nan=False)
    (args.folder/'audit.json').write_text(output)
    print(output)
