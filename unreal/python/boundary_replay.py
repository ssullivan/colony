"""Measure contour errors on the same recorded pixels and coarse proposals."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch

from binocular import Rig
from boundary import restore,refine
from course_hold import body_hash
from projection import Vision,rectify
from propulsion_report import events,first_touches
from score_coral import labels
from score_interception import direction
from surface_aim import silhouette


def projected_disks(geometry,bearing,radius_cm,pose,rig):
    """Reference on the calibrated pixel grid, using offline eye pose and labels."""
    blocked,yaw,pitch = bearing
    distance = np.linalg.norm(geometry[3:]-geometry[:3])/100.
    if blocked>280 or distance<1.:
        return None
    ray = direction(np.radians([yaw,pitch]))
    mount = np.array([.12,0.,.02])
    b = mount@ray
    d = np.sqrt(b*b+distance**2-mount@mount)-b
    result = []
    for side in (-1,1):
        x,y,z = (ray*d-[0.,side*rig.baseline/2,0.])@rig.camera(pose,side).numpy()
        if x<=radius_cm*.01:
            return None
        # Use the same apparent-radius label as the detector training set.
        r = rig.focal*radius_cm*.01/x
        if rig.focal*max(abs(y),abs(z))/x+r>127.5:
            return None
        result.append([127.5+rig.focal*y/x,127.5-rig.focal*z/x,r])
    return np.asarray(result)


def projected_radius(geometry,bearing,radius_cm,pose,rig):
    disks = projected_disks(geometry,bearing,radius_cm,pose,rig)
    return None if disks is None else disks[:,2]


def summarize(results):
    summary = dict(frames=len(results))
    for method in ('coarse','geometric','learned','combined'):
        errors = np.asarray([x[method] for x in results if x[method] is not None])
        summary[method] = dict(accepted=len(errors),within_3px=int((errors<=3.).sum()),
                               median_px=float(np.median(errors)) if len(errors) else None)
    # Keep the same denominator even when one method declines a proposal.
    if results:
        fallback = [x['coarse'] if x['geometric'] is None else x['geometric'] for x in results]
        summary['geometric_combined'] = dict(accepted=len(results),
            within_3px=sum(bool(v<=3.) for v in fallback),median_px=float(np.median(fallback)))
    return summary


@torch.inference_mode()
def acquisition_replay(root,source,spec,excluded,stride=5):
    # Ignore the live handoff, fit and gaze policy when scoring detector scale.
    # Apply both resolutions to identical frames from both arms.
    from detector_sampling import test_pairs,performance
    from rim_detector import load_detector,peaks,prepare
    if body_hash(source)!=spec['source']:
        raise ValueError('Acquisition weights do not match this study')
    state = torch.load(source,map_location='cpu',weights_only=True)['rim_state']
    model = load_detector(state)
    rows = {128:[],256:[]}
    for i,(images,truth) in enumerate(test_pairs(root,excluded)):
        if i%stride:
            continue
        for size in rows:
            top = peaks(model(prepare(images,size==256)))[:,0].numpy()
            rows[size].append((truth,top))
    return dict(stride=stride,results={str(k):performance(v) if v else {} for k,v in rows.items()})


def replay(root,file,source=None):
    spec = json.loads((root/'experiment.json').read_text())
    cfg = Vision(**spec['vision'])
    if spec.get('boundary')!=body_hash(file) or not (spec['rotating'] or spec.get('pulse_only')):
        raise ValueError('Need a recorded boundary experiment and matching network')
    model,meta = restore(file,spec['source'],spec['vision'])
    excluded = set(meta['training']+meta['validation'])
    rig = Rig(cfg.fov,cfg.baseline_cm/100.,cfg.toe)
    log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,_,xyz,radii = events(log)
    bearings = labels(root)
    touches = first_touches(log)
    results = []
    checked = 0
    for seed,*_ in spec['tasks']:
        if seed in excluded:
            raise ValueError('Training seed in replay')
        trace = json.loads((root/f'{seed}-V.json').read_text())['diagnostic']
        frames = np.load(root/f'{seed}-V.npy',mmap_mode='r',allow_pickle=False)
        if len(frames)!=len(trace):
            raise ValueError('Eye recording is incomplete')
        for raw,row in zip(frames,trace):
            ack,p = row['ack'],row['prediction']
            if 'coarse_boxes' in p:
                eyes = rectify(raw,cfg)
                boxes = np.asarray(p['coarse_boxes'])
                predicted = refine(model,eyes,boxes)
                if ('boundary' in p)!=(predicted is not None):
                    raise ValueError('Replay and live acceptance disagree')
                if predicted is not None:
                    np.testing.assert_allclose(predicted[0],p['boundary'],rtol=1.e-5,atol=.001)
                checked += 1
                size = 42.5 if spec['rotating'] else radii[ack][0]
                true = projected_radius(xyz[ack],bearings[ack],size,row['pose'],rig)
                if true is not None and 'observation' in p:
                    fitted = [silhouette(image,*box) for image,box in zip(eyes,boxes)]
                    coarse = float(abs(boxes[:,2]-true).max())
                    geom = None if None in fitted else float(abs(np.asarray(fitted)[:,2]-true).max())
                    learned = None if predicted is None else float(abs(predicted[0][:,2]-true).max())
                    results.append(dict(seed=seed,ack=ack,coarse=coarse,geometric=geom,learned=learned,
                                        combined=coarse if learned is None else learned))
            if ack in touches:
                break
    data = dict(checked=checked,summary=summarize(results),frames=results)
    if source:
        data['sampling'] = acquisition_replay(root,source,spec,excluded)
    return data


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('checkpoint',type=Path)
    parser.add_argument('roots',type=Path,nargs='+')
    parser.add_argument('--source',type=Path,help='Also compare 128 and 256 on identical recorded eye pairs')
    args = parser.parse_args()
    torch.set_num_threads(1)
    for root in args.roots:
        data = replay(root,args.checkpoint,args.source)
        (root/'boundary_replay.json').write_text(json.dumps(data,indent=2,allow_nan=False))
        print(root,data['checked'],data['summary'])
