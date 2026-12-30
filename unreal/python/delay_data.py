"""Build supervised motor records. No outcomes are imported by the online policy."""
import argparse
from collections import deque
import json
from pathlib import Path

import torch
from course_hold import body_hash
from envelope import Envelope
from surge import restore
from train_advantage import collect,ARMS
from window_audit import rows
from window_model import finalists
from delay_motion import forecast,RECOVERY


def reconstruct(seq,j,policy):
    # Recreate only the state consumed by Envelope.forecast. All keys
    # are measured before sending the command on exposure j.
    r = seq[j]
    c = r['capability']
    e = Envelope.__new__(Envelope)
    e.policy = policy
    e.speed,e.motor = c['speed'],r['sensors'][11]
    e.commands = deque(([0.]*5+[x['action'][0] for x in seq[:j]])[-5:],maxlen=5)
    e.delay = c['delay_ms']//50
    e.top,e.scale,e.strength,e.current = c['full_mps'],c['scale'],c['strength'],c['current_mps']
    e.measures = dict(stop_s=c['stop_s'])
    e.tick = e.updated = j
    e.quality = c['confidence']
    return e


def measure(seq,j,option):
    d = option['delay']
    # No speed label across a physical touch or a timeout. A missing
    # recovery suffix must never be filled in with the last measurement.
    future = seq[j+1:j+1+d+RECOVERY]
    active = seq[j:j+d]
    return dict(speed=[x['capability']['speed'] for x in future],
                delivered=[int(x['glide'] if option['drive']==4 else
                               x['speed']==0 and not x['glide'] and not x['escape']) for x in active])


def extract(panel,roots,checkpoint,surge):
    body = torch.load(checkpoint,map_location='cpu',weights_only=True)['body']
    policy = restore(surge,body)
    locations = {}
    for root in roots:
        spec = json.loads((root/'experiment.json').read_text())
        if spec['source']!=body_hash(checkpoint) or spec['surge']!=body_hash(surge):
            raise ValueError('Propulsion checkpoint mismatch')
        locations.update({t[0]:root for t in spec['tasks']})
    bundle = collect(panel,roots)
    for case in bundle['cases']:
        event = case['event']
        if not event:
            continue
        root = locations[case['seed']]
        j = event['tick']
        e = reconstruct(rows(root,case['seed'],'A'),j,policy)
        if e.speed!=event['speed']:
            raise ValueError('Mismatched sensor time')
        event['motor_state'] = forecast(e,event)
        case['response'] = {}
        for i in finalists(event['options'])[1:]:
            o = event['options'][i]
            seq = rows(root,case['seed'],ARMS[o['drive']])
            case['response'][str(o['drive'])] = measure(seq,j,o)
    return bundle


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    for arg in ('out','checkpoint','surge','panel'):
        parser.add_argument(arg,type=Path)
    parser.add_argument('roots',type=Path,nargs='+')
    args = parser.parse_args()
    torch.set_num_threads(1)
    result = extract(args.panel,args.roots,args.checkpoint,args.surge)
    with args.out.open('x') as f:
        json.dump(result,f,allow_nan=False)
    print(args.out,len(result['cases']),'matched cases',flush=True)
