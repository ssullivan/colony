"""Offline checks against recorded actions, exposures and physics callbacks."""
import argparse
import json
from pathlib import Path

import numpy as np

from contact_review import axes,pose_log
from propulsion_report import events
from rotation_panel import BLOCK_MASK
from rotation_report import error_deg
from strategic import DT


def rows(root,seed,arm):
    return json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']


def prefix(seed,base,test,whole=False):
    r,a = base
    s,b = test
    x,y = rows(r,seed,a),rows(s,seed,b)
    i = next((k for k,z in enumerate(x) if 'window' in z['prediction']),len(x))
    j = next((k for k,z in enumerate(y) if 'window' in z['prediction']),len(y))
    if (not whole and i!=j) or (whole and len(x)!=len(y)):
        raise ValueError(f'Unmatched histories {seed} {i} {j} {len(x)} {len(y)}')
    count = len(x) if whole else min(i+1,len(x))
    for key in ('sensors','pose','action','fin'):
        upto = count if whole or key in ('sensors','pose') else i
        if any(x[k][key]!=y[k][key] for k in range(upto)):
            raise ValueError(f'{seed} {a} {b} changed {key} before decision')
    images = [np.load(root/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)[:count]
              for root,arm in (base,test)]
    if len(images[0])!=count or not np.array_equal(*images):
        raise ValueError(f'{seed} {a} {b} different stereo histories')
    return count


def parity(root,old):
    spec = json.loads((root/'experiment.json').read_text())
    total = 0
    valid = 0
    for seed,*_ in spec['tasks']:
        total += prefix(seed,(root,'A'),(old,'K'),True)
        for row in rows(root,seed,'A'):
            p = row['prediction']
            if 'window' in p:
                info = p['window']['preview']
                if info is None:
                    continue
                if any(p['feedback'][k]!=v for k,v in info['forecast'].items()):
                    raise ValueError('Different launch prediction')
                valid += 1
    return dict(cases=len(spec['tasks']),exposures=total,previews=valid)


def observe(root,check=False):
    spec = json.loads((root/'experiment.json').read_text())
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    state,patch,xyz,_ = events(log)
    frames,hits = pose_log(log)
    report = json.loads((root/'rotation_report.json').read_text())
    checks = []
    if check:
        for seed,*_ in spec['tasks']:
            for arm in 'WF':
                checks.append(prefix(seed,(root,'A'),(root,arm)))
    samples = []
    for trial in report['trials']:
        seed,arm = trial['seed'],trial['arm']
        seq = rows(root,seed,arm)
        k = seq[-1]['ack']
        touched,marked = int(trial['touched']),int(trial['marked'])
        if (touched!=int(k in hits) or marked!=int(patch[k][0] if k in patch else 0)):
            raise ValueError(f'First contact disagreement {seed}')
        contact = hits[k][0]-frames[seq[0]['ack']][0] if touched else None
        plans = [(j,x['prediction']['window']) for j,x in enumerate(seq) if 'window' in x['prediction']]
        sample = dict(seed=seed,arm=arm,block=seed&BLOCK_MASK,hit=marked,touched=touched,
                      path=trial['path'],contact_s=contact,ring=trial['shape']==193,
                      error=trial.get('error_deg'),events=len(plans),visible=False,
                      rescored_ms=[seq[j]['control_ms'] for j,_ in plans],
                      costs=[w['ms'] for j,w in plans],gliding=0,braking=0,
                      premature=False,overrides=sum('window_override' in x['prediction'] for x in seq),
                      early_tracking=sum('early_sector' in x['prediction'] for x in seq))
        samples.append(sample)
        if not plans:
            continue
        j,event = plans[0]
        if j!=event['tick']:
            raise ValueError('Wrong exposure time')
        sample.update(reason=event['reason'],decision=j,invalid=not (event['preview'] or {}).get('valid'))
        if not event['options']:
            continue
        opt = event['options'][event['chosen']]
        delay = opt['delay']
        before = seq[j:j+delay]
        sample.update(visible=True,event=event,option=opt,delay=delay,drive=opt['drive'],
                      gliding=sum(bool(x['glide']) for x in before),
                      braking=sum(x['action'][0]<0 for x in before),
                      premature=bool(touched and contact<=(j+delay)*DT),
                      planned=sum(w['chosen']!=0 for _,w in plans),
                      hold_ticks=sum(x['speed']==0 and not x['glide'] and not x['escape'] for x in before),
                      station_ticks=sum(abs(x['capability']['speed'])<.12 and not x['glide'] for x in before))
        if touched:
            label = patch[k][1:4]*.01
            sample.update(measured=label.tolist(),actual_eta=contact-j*DT,
                          actual_mark=patch[k][4:].tolist())
            contact_prediction = opt.get('resweep',opt)
            if contact_prediction['point'] is not None:
                h = min(len(seq)-1,j+delay+10)
                sample.update(point_cm=100*float(np.linalg.norm(label-contact_prediction['point'])),
                              eta_error=contact_prediction['eta']-(contact-j*DT),
                              heading_deg=error_deg(np.asarray(opt['heading']),axes(frames[seq[h]['ack']][1:])[0]),
                              paint_deg=error_deg(np.asarray(contact_prediction['paint']),patch[k][4:]))
    return spec,samples,checks


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    cli.add_argument('old',type=Path)
    args = cli.parse_args()
    result = parity(args.root,args.old)
    (args.root/'parity.json').write_text(json.dumps(result,indent=2))
    print(result)
