"""Compare causal stereo outline refinement before the frozen facet reader."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
import torch

from course_hold import InertialTrack
from object_sr import ObjectSR
from projection import Vision
from propulsion_report import events
from .facet_control import DEFAULT_READER, FacetReader, measure, proposal, stereo_radius
from .outer_audit import worker_log
from .paint import RADIUS, CAMERA_FORWARD
from .replay import recordings
from .spin_trial import VisualSteering, TURN, STUDENT
from .surface_reader import basis


def crops(raw, pair, baseline, refiners):
    hint = proposal(pair[0])
    right = proposal(pair[1])
    boxes = None if hint is None or right is None else (hint,right)
    choices = {'original':hint}
    for name,refiner in refiners.items():
        result = refiner.update(raw,boxes)
        choices[name] = hint if result is None else result[0]
    for name,box in choices.items():
        if box is not None:
            yield name,box,stereo_radius(pair,box,baseline)


@torch.inference_mode()
def audit(panel,visual,net):
    optics = visual.sight
    cfg = Vision(**json.loads((panel/'experiment.json').read_text())['vision'])
    state,_,labels,_ = events(worker_log(panel))
    for e in recordings(panel):
        track = InertialTrack()
        raw = np.load(e['source'],mmap_mode='c')
        refiners = dict(single=ObjectSR(cfg,history=1),temporal=ObjectSR(cfg))
        for i,k in enumerate(e['ack'].tolist()[:-1]):
            track.update(e['sensors'][i].numpy())
            pair = optics.rectify(torch.as_tensor(raw[i])[None])[0]
            views = list(crops(raw[i],pair.numpy(),2*optics.half_baseline_m,refiners))
            if not views:
                continue
            # Reference geometry is used only for scoring, after crop selection.
            xyz = labels[k]
            x,y,z = track.R.T @ ((xyz[3:6]-xyz[:3])/100.)
            depth = x-CAMERA_FORWARD
            if depth<.8:
                continue
            r = optics.focal*RADIUS/depth
            u,v = (y+optics.half_baseline_m)*r/RADIUS,-z*r/RADIUS
            if max(abs(u),abs(v))+1.5*r>127:
                continue
            for name,hint,size in views:
                _,box,conf,normal = measure(net,pair[0],hint,size)
                norm = np.linalg.norm(normal)
                accepted = conf>1. and normal[0]>.72 and norm>.65
                angle = None
                if accepted:
                    predicted = basis(box,optics.focal,track.R) @ (normal/norm)
                    angle = np.degrees(np.arccos(np.clip(predicted@state[k][:3],-1.,1.)))
                yield dict(panel=panel.name,seed=e['seed'],frame=i,method=name,
                           changed=int(not np.array_equal(hint,views[0][1])),
                           center=np.hypot(box[0]-127.5-u,box[1]-127.5-v),
                           radius=abs(box[2]-r),angle=angle)


def run(out,panels):
    torch.set_num_threads(1)
    visual = VisualSteering(TURN,STUDENT)
    data = torch.load(DEFAULT_READER,map_location='cpu',weights_only=True)
    if data['steering']!=visual.sha256:
        raise ValueError('Different steering calibration')
    net = FacetReader().eval()
    net.load_state_dict(data['weights'])
    rows = [row for panel in panels for row in audit(panel,visual,net)]
    with out.open('x',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    groups = {}
    for method in ('original','single','temporal'):
        group = [r for r in rows if r['method']==method]
        groups[method] = {(r['panel'],r['seed'],r['frame']):r['angle']
                          for r in group if r['angle'] is not None}
        angles = [r['angle'] for r in group if r['angle'] is not None]
        print(method,len(group),sum(r['changed'] for r in group),
              np.median([r['center'] for r in group]),np.median([r['radius'] for r in group]),
              len(angles),np.percentile(angles,[50,95]) if angles else None)
    common = set.intersection(*(set(group) for group in groups.values()))
    if common:
        print('Shared paint readings',len(common))
        for name,group in groups.items():
            print(name,np.percentile([group[k] for k in common],[50,95]))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    run(**vars(parser.parse_args()))
