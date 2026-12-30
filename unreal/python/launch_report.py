"""Pair initial proposal frames, not just aggregate control times, against the default fish."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from advantage_panel import digest
from control_budget import CONTROL_BUDGET_MS
from delay_report import report
from launch_parity import verify as parity
from launch_physics import DLL
from resweep import verify
from window_audit import rows


def distribution(values):
    x = np.asarray(values)
    if not len(x):
        return dict(n=0)
    return dict(n=len(values),median=float(np.median(x)),p95=float(np.percentile(x,95)),
                worst=float(x.max()),late=int((x>CONTROL_BUDGET_MS).sum()))


def repeatability(root,previous):
    """Compare repeated live runs independently of the K/Y intervention."""
    specs = [json.loads((p/'experiment.json').read_text()) for p in (previous,root)]
    a,b = specs
    changed = sorted(k for k in set(a)|set(b) if a.get(k)!=b.get(k))
    if set(changed)-{'launch_overlap','launch_prefit','launch_kernel'}:
        raise ValueError('Different scenario or model settings: '+str(changed))
    result = dict(changed=changed,reference=previous.name)
    for arm in 'KY':
        frames = images = commands = 0
        different = []
        for seed,*_ in b['tasks']:
            old,new = (rows(p,seed,arm) for p in (previous,root))
            x,y = (np.load(p/f'{seed}-{arm}.npy',mmap_mode='r',allow_pickle=False)
                   for p in (previous,root))
            if len(x)!=len(old) or len(y)!=len(new):
                raise ValueError(f'Truncated images on {seed} {arm}')
            n = min(len(x),len(y))
            frames += n
            images += int(np.all(x[:n]==y[:n],axis=(1,2,3)).sum())
            same = sum(i['action']==j['action'] and i['fin']==j['fin'] for i,j in zip(old,new))
            commands += same
            if same!=n or len(x)!=len(y):
                different.append(seed)
        result[arm] = dict(paired_frames=frames,identical_images=images,
                           identical_commands=commands,changed_swims=different)
    return result


def benchmark(root,manifest,bundle,body,surge,reference=None):
    models = json.loads(bundle.read_text())
    verify(models['Z'],models['Y'])
    spec = json.loads((root/'experiment.json').read_text())
    if (spec['window_part']!='adv-fast' or not spec.get('launch_kernel') or
            spec['window_hash']!=digest(bundle) or
            json.loads(manifest.read_text()).get('frozen')!=digest(bundle)):
        raise ValueError('Unexpected launch study or binary')
    result = report(root,manifest,models,body,surge)
    # A local rebuild can change the DLL timestamp. Keep both identities
    # and still require the full score, geometry and action replay checks.
    result['kernels'] = dict(recorded=spec['launch_kernel'],replay=digest(DLL))
    if result['kernels']['recorded']!=result['kernels']['replay']:
        print('Warning: replay uses a different DLL build. See the kernel hashes in the report.')
    result['launch_overlap'] = spec.get('launch_overlap',False)
    result['launch_prefit'] = spec.get('launch_prefit',False)
    times = []
    for case in result['cases']:
        seed = case['seed']
        j = case['Y']['decision']
        if j is None:
            continue
        base,fast = (rows(root,seed,arm)[j] for arm in 'KY')
        event = fast['prediction']['window']
        # Count the whole tick, including camera processing and motor commands.
        # The baseline runs its normal planner on the identical exposure.
        item = dict(seed=seed,path=case['path'],tick=j,default_ms=base['control_ms'],
                    control_ms=fast['control_ms'],window_ms=event['ms'],
                    outlines=int(fast['prediction'].get('reused_outline',False)),
                    perception_ms=fast['perception_ms'],planning_ms=fast['planning_ms'],**event.get('fast_launch',{}))
        times.append(item)
    result['initial'] = {}
    for key,subset in [('all',times),('vertical',[t for t in times if t['path']=='spinRingV'])]:
        result['initial'][key] = {k:distribution([t[k] for t in subset])
                                 for k in ('default_ms','control_ms','window_ms','perception_ms','planning_ms')}
    result['reuse'] = {k:sum(t.get(k,0) for t in times) for k in ('schedules','curves','outlines')}
    result['exposures'] = times
    result['parity'] = parity(root,body,surge)
    if reference is not None:
        result['repeatability'] = repeatability(root,reference)
        print(result['repeatability'])
    return result


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    for field in ('root','manifest','bundle','body','surge'):
        cli.add_argument(field,type=Path)
    cli.add_argument('--reference',type=Path,help='Earlier live run of this same frozen panel')
    args = cli.parse_args()
    torch.set_num_threads(1)
    result = benchmark(**vars(args))
    print(result['initial'],result['reuse'],result['parity'])
    (args.root/'launch_report.json').write_text(json.dumps(result,indent=2,allow_nan=False))
