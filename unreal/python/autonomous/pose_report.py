"""Verify sensor-only pose choices against matched live Unreal recordings."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from .cube_approach import audit
from .hull_native import Native
from .hull_report import search_inputs
from .outer_audit import write
from .pose_study import choose
from .replay import recordings


def paired(pairs):
    backend = Native()
    seen = set()
    for baseline, panel in pairs:
        workers = {json.loads((p/'experiment.json').read_text())['worker'] for p in (baseline,panel)}
        if len(workers)!=1:
            raise ValueError('Different workers')
        scores = {(r['arm'],r['seed']):r for r in audit([baseline,panel],hull=True)}
        for a,b in zip(recordings(baseline),recordings(panel),strict=True):
            family = b['seed']%(61<<22)
            if family in seen or a['task']!=b['task'] or b['arm'] not in ('hull_pose','hull_ranked','hull_update','hull_guarded'):
                raise ValueError('Expected unique matched pose trials')
            seen.add(family)
            i, = [j for j,x in enumerate(b['outer']) if 'hull_plan' in x]
            if 'hull_plan' not in a['outer'][i] or b['forced'][i:].any():
                raise ValueError('Different start or overridden motor plan')
            for key in ('sent','applied'):
                torch.testing.assert_close(a[key][:i],b[key][:i],rtol=0,atol=0)
            history = []
            args,tr = search_inputs(b,i,True,extended=True,history=history)
            solve = choose
            if b['arm'] in ('hull_ranked','hull_update','hull_guarded'):
                from .pose_student import Ranker
                ranker = Ranker()
                if family in ranker.families or b['pose_sha256']!=ranker.sha256:
                    raise ValueError('Changed ranking network or reused start family')
                solve = ranker.choose
            commands,info = solve(backend,args[0],tr,args[-1])
            for key,value in info.items():
                np.testing.assert_allclose(value,b['outer'][i]['hull_plan'][key],rtol=0,atol=1.e-6)
            details = {}
            if b['arm'] in ('hull_update','hull_guarded'):
                from .pose_feedback import Recheck
                if a['arm']!='hull_ranked' or a['pose_sha256']!=b['pose_sha256']:
                    raise ValueError('Expected the matched ranking model')
                outline,calibration = history
                check = Recheck(backend,args[0],commands,tr,info['seconds'],guarded=b['arm']=='hull_guarded')
                images = np.load(b['source'],mmap_mode='r')
                j = i+check.at
                for key in ('sent','applied'):
                    torch.testing.assert_close(a[key][:j],b[key][:j],rtol=0,atol=0)
                for tick in range(i+1,j+1):
                    result = check.observe(outline,commands,tick-i,images[tick],b['motion'][tick],calibration)
                commands,update = result
                for key,value in update.items():
                    np.testing.assert_allclose(value,b['outer'][j]['hull_update'][key],rtol=0,atol=1.e-6)
                details = dict(update_tick=j,update_ms=float(b['control_ms'][j]),
                               candidate=update['candidate'],prior_deg=update.get('prior_deg'),
                               updated_deg=update.get('updated_deg'),revised_deg=update.get('revised_deg'),
                               gain=update.get('gain'))
            sent = b['sent'][i:].numpy()
            np.testing.assert_allclose(commands[:len(sent)],sent,rtol=0,atol=1.e-6)
            base = scores[a['arm'],a['seed']]
            yield dict(baseline=a['arm'],base=base['terminal'],base_angle=base['angle_deg'],
                       base_s=base['seconds'],**scores[b['arm'],b['seed']],tick=i,
                       turns=info['turns'],planned_deg=info['angle'],planned_s=i*.05+info['seconds'],
                       plan_ms=float(b['control_ms'][i]),checks=info.get('checks',8),
                       base_ms=float(a['control_ms'][i]),**details)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pair',type=Path,nargs=2,action='append',required=True)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    write(args.out,list(paired(args.pair)))
