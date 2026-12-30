"""Score the open-loop proposal and corrected position on identical decisions."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from train_physical_intercept import read_trial,episode
from replanned_motion import examples,restore
from open_water import digest
from audit_lead import sample


@torch.no_grad()
def audit(root,checkpoint):
    torch.set_num_threads(1)
    spec,table,events,log = read_trial(root)
    if digest(checkpoint)!=spec['replan']:
        raise ValueError('Wrong self-motion checkpoint')
    model,meta = restore(checkpoint)
    out = {}
    for arm in ('timing','replan'):
        groups = {'all':[], 'loop_sphere':[], 'accelerate':[]}
        for seed,path,shape in spec['tasks']:
            if seed in meta['seeds']:
                raise ValueError('Evaluation seed in fit or validation')
            rows,truth,touch,_ = episode(root,seed,shape,arm,table,events,log)
            rows = rows[:touch]
            for x,y,mask,i in examples(rows,truth):
                p = rows[i]['prediction']
                offset = .8*model(x[None])[0].numpy()
                if arm=='replan' and not np.allclose(np.asarray(p['fish_knots'])-p['proposal_knots'],
                                                       offset,atol=2.e-5,rtol=0):
                    raise ValueError('Offline and live estimates differ')
                errors = np.stack([np.linalg.norm(y,axis=1),np.linalg.norm(y-offset,axis=1)],1)
                errors[~mask] = np.nan
                h = p['meeting_seconds']/.05
                meeting = None
                if i+h<=len(rows)+1.e-6:
                    body = np.array(rows[i]['viewpoint']['body'])
                    actual = sample(truth[:,0],min(i+h,len(rows)))-truth[i,0]+body
                    diff = sample(np.vstack((np.zeros(3),offset)),h/5)
                    raw = np.array(p['planned_fish'])-(diff if arm=='replan' else 0.)
                    meeting = [np.linalg.norm(actual-raw),np.linalg.norm(actual-raw-diff),h*.05]
                item = (errors,meeting)
                groups['all'].append(item)
                if path=='loop' and not shape:
                    groups['loop_sphere'].append(item)
                if path=='accelerate':
                    groups[path].append(item)
        out[arm] = {}
        for key,items in groups.items():
            errors = np.stack([e for e,m in items])
            meet = np.array([m for e,m in items if m is not None])
            out[arm][key] = dict(horizons_s=[.5,1.,2.,2.5],
                windows=np.isfinite(errors[:,:,0]).sum(0)[[1,3,7,9]].tolist(),
                raw_corrected_m=np.nanmean(errors,0)[[1,3,7,9]].tolist(),
                meeting_frames=len(meet),meeting_raw_corrected_m_and_s=meet.mean(0).tolist())
    (root/'self_motion.json').write_text(json.dumps(out,indent=2))
    print(out)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('checkpoint',type=Path)
    audit(**vars(parser.parse_args()))
