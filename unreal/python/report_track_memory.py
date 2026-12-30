"""Paired live physical-touch results and stereo availability."""
from control_budget import control_timing
import argparse
import csv
import json
from pathlib import Path
import numpy as np

from train_physical_intercept import read_trial,episode

ARMS = ('current','D','memory')


def capture_stats(rows):
    # Count interruptions only after a real observation. Exclude incomplete
    # recovery windows to avoid treating a successful early hit as a lost track.
    obs = np.array(['observation' in r['prediction'] for r in rows],bool)
    gaps = [i for i in range(1,len(obs)-24) if obs[i-1] and not obs[i:i+5].any()]
    recovered = sum(bool(obs[i+5:i+25].any()) for i in gaps)
    return dict(gaps=len(gaps),recovered=recovered,measured=int(obs.sum()),
                planned=sum('contact_tick' in r['prediction'] for r in rows),
                extended=sum('contact_tick' in r['prediction'] and r['prediction'].get('age',0)>.45 for r in rows),
                blended=sum('memory_blend' in r['prediction'] for r in rows))


def audit_gate(rows):
    for row in rows:
        p = row['prediction']
        if 'observation' in p and (p.get('memory_weight',0.) or
                p.get('memory_gap',0) or 'memory_blend' in p or p.get('memory_only')):
            raise ValueError('Memory active during a stereo fix')


def summarize(group,arms=ARMS):
    data = {}
    by_case = {r['seed']:r for r in group if r['arm']==arms[-1]}
    for arm in arms:
        items = [r for r in group if r['arm']==arm]
        values = [ms for r in items for ms in r['control']]
        delta = [by_case[r['seed']]['hit']-r['hit'] for r in items]
        shared = [50*(by_case[r['seed']]['tick']-r['tick']) for r in items
                  if r['hit'] and by_case[r['seed']]['hit']]
        totals = {k:sum(r[k] for r in items) for k in
                  ('hit','measured','planned','extended','blended','gaps','recovered','obstacles','close_miss')}
        data[arm] = dict(n=len(items),**totals,ticks=len(values),over80=sum(x>80 for x in values),
                         **control_timing(values),
                         gained=delta.count(1),lost=delta.count(-1),shared=len(shared),
                         median_delta_ms=float(np.median(shared)) if shared else None)
    return data


def check_reference(spec,root):
    prior = json.loads((root/'experiment.json').read_text())
    def conditions(run):
        return {k:v for k,v in run.items() if k not in ('baseline_from','original_proposals')}
    if not prior.get('retarget') or prior.get('baseline_from') or conditions(prior)!=conditions(spec):
        raise ValueError('Baseline conditions do not match')
    records = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    if len(records)!=2*len(spec['tasks']):
        raise ValueError('Incomplete reference')
    for i,task in enumerate(spec['tasks']):
        pair = records[2*i:2*i+2]
        if ({r['arm'] for r in pair}!={'strategic','retarget'} or
                any([r['seed'],r['path'],r['shape']]!=task for r in pair)):
            raise ValueError('Incorrect reference pair')
    return [r for r in records if r['arm']=='strategic']


def audit_course(rows,arm):
    for d in rows:
        c = d.get('course')
        if (c is not None)!=(arm=='course'):
            raise ValueError('Incorrect course arm')
        if c is None:
            continue
        side = d.get('sidestep')
        if d['escape']:
            mode = 'escape'
        elif side is not None:
            mode = 'inspect'
        else:
            mode = 'turn' if abs(d['command'][1])>.2 else 'hold'
        if c['mode']!=mode or not -1.<=c['fin']<=1.:
            raise ValueError('Incorrect course command')
        if mode!='hold' and c['fin']!=(side['demand'] if mode=='inspect' else 0.):
            raise ValueError('Course policy overrode a maneuver')
    if arm=='course' and not any(abs(d['course']['fin'])>1.e-4 and
                                  d['course']['mode']=='hold' for d in rows):
        raise ValueError('No pectoral correction')


def report(root):
    spec,table,events,log = read_trial(root)
    if not spec.get('memory'):
        raise ValueError('No trained memory')
    tasks = spec['tasks']
    records = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    paired = spec.get('gap_only',False)
    arms = ('D','memory') if paired else ARMS
    timing = bool(spec.get('timing'))
    if timing:
        arms = ('baseline','timing')
    if spec.get('replan'):
        arms = ('timing','replan')
    if spec.get('adaptive'):
        arms = ('timing','replan','adaptive')
    if spec.get('strategic'):
        arms = ('strategic','committed') if spec.get('commitment') else ('timing','strategic')
    if spec.get('retarget'):
        arms = ('strategic','retarget')
    if spec.get('speed_change'):
        arms = ('retarget','motion')
    if spec.get('course'):
        arms = ('retarget','course')
    if spec.get('learn_speed'):
        arms = ('retarget','water')
    reference = None
    if spec.get('baseline_from'):
        other = root/spec['baseline_from']
        old = check_reference(spec,other)
        if len(records)!=len(old) or any(r['arm']!='retarget' for r in records):
            raise ValueError('Expected a full candidate repeat')
        records = [r for pair in zip(old,records) for r in pair]
        reference = (other,*read_trial(other)[1:])
    width = len(arms)
    if len(records)!=width*len(tasks):
        raise ValueError('Incomplete experiment')
    trajectories = {}
    rows = []
    for i,(seed,path,shape) in enumerate(tasks):
        group = records[width*i:width*(i+1)]
        if {r['arm'] for r in group}!=set(arms):
            raise ValueError('Incomplete group')
        target = None
        for r in group:
            a = r['arm']
            if (r['seed'],r['path'],r['shape'])!=(seed,path,shape):
                raise ValueError('Case changed')
            source = reference if a=='strategic' and reference else (root,table,events,log)
            diag,truth,tick,obstacles = episode(source[0],seed,shape,a,*source[1:])
            if target is None:
                target = truth[:,1]
                trajectories[seed] = np.round(target,3).tobytes()
            if not np.allclose(target,truth[:,1],atol=.001,rtol=0):
                raise ValueError('Different target trajectory')
            if any(d['glide'] and abs(d['action'][0])>1e-6 for d in diag):
                raise ValueError('Powered glide')
            prefix = diag[:tick]
            stats = capture_stats(prefix)
            if spec.get('course'):
                audit_course(diag,'course' if spec.get('learn_speed') else a)
            if spec.get('learn_speed'):
                if any(('water' in d)!=(a=='water') for d in diag):
                    raise ValueError('Resistance estimator in incorrect arm')
                if a=='water' and not any(d['water']['age']==0 for d in prefix):
                    raise ValueError('No online speed updates')
            if spec.get('speed_change'):
                used = any('motion_blend' in d['prediction'] for d in prefix)
                if used!=(a=='motion'):
                    raise ValueError('Missing or unexpected learned motion intervention')
            if not timing and a!='memory' and (stats['blended'] or stats['extended']):
                raise ValueError('Memory leaked into a control')
            if timing and any(('meeting_seconds' in d['prediction'])!=(a in ('timing','replan','adaptive','strategic','committed','retarget','motion','course','water'))
                              for d in prefix if 'contact_tick' in d['prediction']):
                raise ValueError('Incorrect timing arm')
            if spec.get('replan'):
                used = sum(bool(d['prediction'].get('replanned')) for d in prefix)
                if a=='adaptive':
                    for d in prefix:
                        p = d['prediction']
                        if ('selection' not in p or (p.get('replanned') and not p['selection'])
                                or (p.get('replanned') and 'proposal_knots' not in p)):
                            raise ValueError('Incorrect adaptive intervention')
                elif bool(used)!=(a=='replan'):
                    raise ValueError('Incorrect replanning arm')
            if timing or (paired and a=='memory'):
                audit_gate(diag)
            if not paired and a=='memory' and not stats['blended']:
                raise ValueError('No intervention')
            rows.append(dict(case=i+1,seed=seed,arm=a,path=path,shape='torus' if shape else 'sphere',
                         extra=not spec.get('crossings') and i>=len(tasks)-spec['extra_loops']-4,hit=int(tick is not None),tick=tick,
                         closest=r['closest'],close_miss=int(tick is None and r['closest']<=.6),
                         obstacles=obstacles,**stats,control=[d['control_ms'] for d in prefix]))
    groups = dict(all=rows,balanced=[r for r in rows if not r['extra']],
                  loop_sphere=[r for r in rows if r['path']=='loop' and r['shape']=='sphere'])
    if spec.get('strategic'):
        groups['faster'] = [r for r in rows if r['path'].startswith('fast_')]
        groups['loop_sphere'] = [r for r in rows if r['path'].endswith('loop') and r['shape']=='sphere']
        groups['fast_accelerate_sphere'] = [r for r in rows if r['path']=='fast_accelerate' and r['shape']=='sphere']
    for field in ('shape','path'):
        for key in sorted({r[field] for r in rows}):
            groups[key] = [r for r in rows if r[field]==key]
    result = {k:summarize(v,arms) for k,v in groups.items()}
    if paired and not result['all'][arms[-1]]['blended']:
        raise ValueError('No gap interventions')
    if spec.get('adaptive'):
        from selector_review import compare
        compare(root,rows,trajectories,result)
    for name,g in result.items():
        print(name,[g[a]['hit'] for a in arms],'of',g[arms[0]]['n'])
    print(result['all'])
    (root/'summary.json').write_text(json.dumps(result,indent=2))
    with (root/'cases.csv').open('w',newline='') as f:
        writer = csv.DictWriter(f,fieldnames=[k for k in rows[0] if k!='control'],extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    report(**vars(p.parse_args()))
