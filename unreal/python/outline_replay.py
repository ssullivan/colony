"""Repeat the same boundary search at different sampling densities, offline."""
import argparse
from functools import lru_cache
import json
from pathlib import Path
import numpy as np
import torch
from torch.nn import functional as F
from projection import Vision,rectify,rectilinear_uv_to_retinal_uv
from propulsion_report import events,first_touches
from surface_aim import silhouette


@lru_cache(maxsize=6)
def grid(cfg,width):
    y,x = np.mgrid[:width,:width]
    uv = (np.stack((x,y),-1)+.5)/width
    return torch.tensor(2*rectilinear_uv_to_retinal_uv(uv,cfg)-1,dtype=torch.float32)[None]


def sample(pair,cfg,width):
    if width==256:
        return rectify(pair,cfg)
    # Sample directly from the saved nonuniform observation, never from a
    # previously rectified or resized image. No extra source pixels exist.
    src = torch.tensor(pair,dtype=torch.float32)[None]
    return F.grid_sample(src,grid(cfg,width),align_corners=False,
                         padding_mode='border')[0].round().byte().numpy()


def measure(pair,boxes,focal):
    sizes = []
    for eye,(cx,cy,r,z) in zip(pair,boxes):
        fit = silhouette(eye,cx,cy,r)
        if fit is None:
            return None
        sizes.append(fit[2]*z/np.hypot(focal,fit[2]))
    if abs(sizes[0]-sizes[1])>.035:
        return None
    size = float(np.mean(sizes))
    return size if .1<size<.6 else None


def compare(root):
    spec = json.loads((root/'experiment.json').read_text())
    cfg = Vision(**spec['vision'])
    if cfg.mode!='warped' or not spec.get('pulse_only'):
        raise ValueError('Expected a warped pulse replay with paired eye captures')
    focal = 128/np.tan(np.deg2rad(cfg.fov)/2)
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,labels,radii = events(log)
    touches = first_touches(log)
    errors = {128:[],256:[],512:[]}
    for seed,*_ in spec['tasks']:
        images = np.load(root/f'{seed}-T.npy',mmap_mode='r',allow_pickle=False)
        trace = json.loads((root/f'{seed}-T.json').read_text())['diagnostic']
        if len(trace)!=len(images):
            raise ValueError('Eye and control traces are not synchronized')
        for pair,row in zip(images,trace):
            a = row['ack']
            p = row['prediction']
            v = labels[a]
            if 'outline_boxes' in p and 1.<=np.linalg.norm(v[:3]-v[3:])/100.<4.:
                for width,values in errors.items():
                    size = measure(sample(pair,cfg,width),p['outline_boxes'],focal)
                    if width==256:
                        recorded = p.get('disk_radius')
                        if size!=recorded and (size is None or recorded is None or abs(size-recorded)>1.e-6):
                            raise ValueError(f'Cannot reproduce live silhouette for {a}')
                    values.append(None if size is None else abs(100*size-radii[a][0]))
            if a in touches:
                break
    results = {}
    for width,values in errors.items():
        accepted = [x for x in values if x is not None]
        results[width] = dict(frames=len(values),accepted=len(accepted),
                              within_3cm=int(sum(x<=3. for x in accepted)),
                              median_abs_cm=float(np.median(accepted)) if accepted else None)
    return results


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('roots',nargs='+',type=Path)
    torch.set_num_threads(1)
    for root in parser.parse_args().roots:
        result = compare(root)
        (root/'outline_replay.json').write_text(json.dumps(result,indent=2,allow_nan=False))
        print(root,result)
