"""Same sites and captured images, original versus native stereo."""
import argparse
import json
import time
from pathlib import Path
import numpy as np
import torch
from binocular import Rig
from odometry import triangulate
import native_retina
from projection import Vision, rectify


def measure(folder):
    cfg = Vision(**json.loads((folder/'stats.json').read_text())['vision'])
    data = np.load(folder/'pair.npz')
    rig = Rig(*data['optics'])
    raw = torch.tensor(data['eyes']).float()
    rect = torch.tensor(rectify(data['eyes'],cfg)).float()
    # Outer checkerboard, excluding the lower foreground and peripheral probes.
    sites = torch.cartesian_prod(*[torch.arange(12.,246.,8.)]*2)
    sites = sites[((sites-127.5).abs().amax(1)>72)&(sites[:,1]<224)&
                  ~((sites[:,0].sub(127.5).abs()>75)&(sites[:,1]>115)&(sites[:,1]<171))]
    result = {}
    accepted = []
    for name in ('rectified','native'):
        def run(x):
            if name=='native':
                return native_retina.triangulate(raw,rig,data['gaze'],x,cfg)
            return triangulate(rect,rig,data['gaze'],x)
        rows = [run(group) for group in sites.split(49)]
        errors = {tuple(p):float(abs(d-2)*100) for row in rows for p,d in zip(row[-1],row[1])}
        accepted.append(errors)
        times = []
        for _ in range(32):
            start = time.perf_counter()
            run(sites[:49])
            times.append(1000*(time.perf_counter()-start))
        result[name] = dict(accepted=len(errors),total=len(sites),
            median_cm=float(np.median(list(errors.values()))),
            over_20_cm=sum(e>20 for e in errors.values()),
            stereo_49_ms=float(np.median(times[2:])))
    common = accepted[0].keys() & accepted[1].keys()
    for k,e in zip(result,accepted):
        result[k]['common_median_cm'] = float(np.median([e[p] for p in common]))
        result[k]['common_count'] = len(common)
    return result


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    stats = measure(args.folder)
    print(stats)
    (args.folder/'native-stereo.json').write_text(json.dumps(stats,indent=2))
