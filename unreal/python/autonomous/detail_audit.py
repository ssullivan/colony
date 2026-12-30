"""Compare accepted paint readings and causal predictions on identical exposures."""
import argparse
import csv
import math
from pathlib import Path

import numpy as np
import torch

from course_hold import InertialTrack
from propulsion_report import events
from .facet_control import DEFAULT_READER, FacetReader, measure, proposal, stereo_radius
from .facet_memory import FaceTrack
from .outer_audit import worker_log
from .paint_detail import PaintDetail,choose_reading
from .policy import DT
from .replay import recordings
from .spin_trial import VisualSteering, TURN, STUDENT
from .surface_reader import basis


def angle(a,b):
    return float(np.degrees(np.arccos(np.clip(a@b,-1.,1.))))


def forecast(m,seconds):
    if m.rate is None:
        return None
    theta = math.atan2(m.phase[1],m.phase[0])+m.rate*seconds
    return np.r_[-math.cos(theta),m.axis*math.sin(theta)]


@torch.inference_mode()
def audit(panel,optics,net):
    state,_,_,_ = events(worker_log(panel))
    for e in recordings(panel):
        track = InertialTrack()
        raw = np.load(e['source'],mmap_mode='c')
        methods = dict(original=None,native=PaintDetail(),aligned=PaintDetail(True),gated=PaintDetail(True))
        memories = {k:FaceTrack() for k in methods}
        keys = e['ack'].tolist()[:-1]
        for i,k in enumerate(keys):
            track.update(e['sensors'][i].numpy())
            pair = optics.rectify(torch.as_tensor(raw[i])[None])[0]
            hint = proposal(pair[0].numpy())
            observed = False
            if hint is not None:
                size = stereo_radius(pair.numpy(),hint,2*optics.half_baseline_m)
                _,box,conf,n = measure(net,pair[0],hint,size)
                norm = np.linalg.norm(n)
                observed = conf>1. and n[0]>.72 and norm>.65
            for method,reader in methods.items():
                m = memories[method]
                vector = None
                if observed:
                    v = n/norm
                    if reader is not None:
                        v = reader.read(raw[i],optics,box,track.R,v,m)
                    frame = basis(box,optics.focal,track.R)
                    if method=='gated':
                        v = choose_reading(n/norm,v,frame,m)
                    vector = frame@v
                m.advance(vector)
                row = dict(panel=panel.name,seed=e['seed'],frame=i,method=method,
                           reading=None if vector is None else angle(vector,state[k][:3]))
                for steps in (0,10,20,40,60):
                    pred = forecast(m,steps*DT)
                    row[f'forecast_{steps}'] = (angle(pred,state[keys[i+steps]][:3])
                        if pred is not None and i>=40 and i+steps<len(keys) else None)
                yield row


def run(out,panels):
    torch.set_num_threads(1)
    visual = VisualSteering(TURN,STUDENT)
    data = torch.load(DEFAULT_READER,map_location='cpu',weights_only=True)
    if data['steering']!=visual.sha256:
        raise ValueError('Different steering calibration')
    net = FacetReader().eval()
    net.load_state_dict(data['weights'])
    rows = [row for p in panels for row in audit(p,visual.sight,net)]
    with out.open('x',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)
    for key in ('reading','forecast_0','forecast_10','forecast_20','forecast_40','forecast_60'):
        values = np.array([r[key] for r in rows],float).reshape(-1,4)
        common = values[np.isfinite(values).all(1)]
        print(key,np.isfinite(values).sum(0),len(common),
              np.percentile(common,[50,95],axis=0).round(3) if len(common) else None)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    run(**vars(parser.parse_args()))
