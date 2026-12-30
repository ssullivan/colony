"""Offline analysis of the paired four-arm attention and stereo trial."""
from control_budget import CONTROL_BUDGET_MS
import argparse
import csv
import json
from collections import Counter
from pathlib import Path

import numpy as np

from directional_reefs import layouts
from report_interceptor import contact_delta

ARMS = ('legacy','predictive','stereo','shape')
LABELS = ('Neither','Attention only','Stereo only','Both')


def read(path):
    return json.loads(path.read_text())


def collect(root,arms=ARMS):
    records = []
    times = {arm:[] for arm in arms}
    geometry = {}
    config = None
    for marker in sorted(root.glob('*/scored.txt')):
        folder = Path(marker.read_text())
        trial = read(folder/'trial.json')
        score = read(folder/'score.json')
        signature = {k:trial[k] for k in ('files','code','arms','attention_modes','route_hash',
                     'baseline_route_hash','baseline','vision','optimizations','torch','threads')}
        if config is None:
            config = signature
        if (signature!=config or not trial['factorial'] or tuple(trial['arms'])!=arms
                or tuple(trial['attention_modes'])!=arms):
            raise ValueError(f'Changed trial settings in {folder}')
        logged = [json.loads(line) for line in marker.with_name('swim.log').read_text().splitlines()
                  if line.startswith('{"model"')]
        expected = [(seed,arms[j]) for seed,order in zip(trial['seeds'],trial['order']) for j in order]
        if [(x['seed'],x['model']) for x in logged]!=expected:
            raise ValueError('Actual execution order differs from manifest')
        closest = {(r['seed'],r['model']):r['closest'] for r in logged}
        reefs = layouts(folder)
        timed = trial['objective']=='timed-touch'
        for i,seed in enumerate(trial['seeds']):
            if geometry.setdefault(seed,reefs[seed][:3])!=reefs[seed][:3]:
                raise ValueError(f'Layout changed for seed {seed}')
            for j,arm in enumerate(arms):
                x = score[arm]['records'][i]
                data = read(folder/f'gaze-{i}-{arm}.json')
                if data['seed']!=seed or x['seed']!=seed or data['beacon']!=trial['beacons'][i]:
                    raise ValueError('Reef or target changed')
                diag = data['diagnostic']
                pred = [r['prediction'] for r in diag]
                if any(('attention_gain' in p and arm not in ('predictive','shape')) or
                       ('stereo_support' in p and arm not in ('stereo','shape','learned')) for p in pred):
                    raise ValueError('Unexpected attention or stereo feature')
                timing = {}
                if trial.get('timing_trial'):
                    count = sum('approach_eta' in p or 'contact_eta' in p for p in pred)
                    if count and arm!='learned':
                        raise ValueError('Timing model leaked into a control arm')
                    timing = dict(eta_ticks=count,adjusted_ticks=sum(
                        abs(p.get('clock_shift',0))>1e-6 or
                        abs(p.get('lead_original',0)-p.get('lead',0))>1e-6 and 'lead_original' in p
                        for p in pred))
                ms = [r['control_ms'] for r in diag]
                times[arm].extend(ms)
                delta = contact_delta(dict(path=trial['target_path'],offset=trial['pulse_offset']),x) if timed else None
                touch = int(x.get('touched',0))
                records.append(dict(seed=seed,path=trial['target_path'],task='timed' if timed else 'moving',
                    shape='torus' if data['beacon']==193 else 'sphere',arm=arm,
                    closest_m=round(closest[seed,arm],5),
                    order=1+trial['order'][i].index(j),success=x['arrival'],clean=x['clean'],
                    passed=x['passed'],impacts=x['contacts'],collision=int(x['contacts']>0),
                    touch=touch,clean_touch=touch*(not x['contacts']),
                    error_ms=None if delta is None else round(1000*delta,5),
                    near100=int(delta is not None and abs(delta)<=.1001),
                    near250=int(delta is not None and abs(delta)<=.2501),
                    attention=sum(p.get('attention_gain',1)>1.01 for p in pred),
                    rim=sum(p.get('stereo_support')=='rim' for p in pred),
                    ticks=len(ms),**timing,p95=round(float(np.percentile(ms,95)),3)))
    return records,times,config


def contrasts(rows,task,metric):
    pairs = {}
    for r in rows:
        if task and r['task']!=task:
            continue
        key = r['seed'],r['path'],r['shape']
        pairs.setdefault(key,{})[r['arm']] = r[metric]
    x = np.array([[case[a] for a in ARMS] for case in pairs.values()],float)
    if not len(x):
        return {}
    a,b,c,d = x.T
    # Within-case percentage-point effects, averaging over the other switch.
    effects = np.stack(((b-a+d-c)/2,(c-a+d-b)/2,d-c-b+a),axis=1)
    seeds = np.array([key[0] for key in pairs])
    grouped = np.array([effects[seeds==s].mean(0) for s in np.unique(seeds)])
    # Resample whole reefs, preserving shape, objective and mode pairing.
    idx = np.random.default_rng(823).integers(len(grouped),size=(20000,len(grouped)))
    bounds = np.percentile(grouped[idx].mean(1)*100,[2.5,97.5],axis=0)
    return {label:dict(pp=round(float(effect),2),interval=np.round(ci,2).tolist())
            for label,effect,ci in zip(('attention','stereo','interaction'),effects.mean(0)*100,bounds.T)}


def report(root,partial=False):
    rows,times,config = collect(root)
    if not rows:
        raise ValueError('No completed blocks')
    if not partial:
        if len(rows)!=96 or len({r['seed'] for r in rows})!=6:
            raise ValueError('Incomplete trial')
        for arm in ARMS:
            armrows = [r for r in rows if r['arm']==arm]
            if Counter(r['order'] for r in armrows)!={i:6 for i in range(1,5)}:
                raise ValueError('Unbalanced order')
            for task in ('moving','timed'):
                sets = [[(r['seed'],r['path']) for r in armrows if r['task']==task and r['shape']==shape]
                        for shape in ('sphere','torus')]
                if len(set(sets[0]))!=6 or sorted(sets[0])!=sorted(sets[1]):
                    raise ValueError('Unpaired shape swap')
    totals = {}
    for arm in ARMS:
        selected = [r for r in rows if r['arm']==arm]
        ms = np.array(times[arm])
        total = totals[arm] = dict(steps=len(ms),p95=round(float(np.percentile(ms,95)),2),
                                  budget_ms=CONTROL_BUDGET_MS,late=int((ms>CONTROL_BUDGET_MS).sum()),p99=round(float(np.percentile(ms,99)),2))
        for task in ('moving','timed','all'):
            for shape in ('sphere','torus','all'):
                group = [r for r in selected if (task=='all' or r['task']==task) and
                         (shape=='all' or r['shape']==shape)]
                errors = [abs(r['error_ms']) for r in group if r['error_ms'] is not None]
                total[task+'-'+shape] = dict(n=len(group),
                    mean_closest_m=round(float(np.mean([r['closest_m'] for r in group])),3) if group else None,
                    mae=round(float(np.mean(errors)),2) if errors else None,
                    **{k:sum(r[k] for r in group) for k in ('success','clean','passed','collision','impacts',
                        'touch','clean_touch','near100','near250','attention','rim')})
        print(arm,total['moving-all']['success'],total['timed-all']['touch'],
              total['timed-all']['success'],total['all-all']['collision'],total['p95'])
    if not partial:
        effects = {name:contrasts(rows,task,metric) for name,task,metric in [
            ('arrival','moving','success'),('touch','timed','touch'),('clean_touch','timed','clean_touch'),
            ('exact','timed','success'),('near100','timed','near100'),('collision',None,'collision')]}
        (root/'analysis.json').write_text(json.dumps(dict(totals=totals,effects=effects,config=config),indent=2))
        with (root/'swims.csv').open('w',newline='') as f:
            writer = csv.DictWriter(f,fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('--partial',action='store_true')
    report(**vars(p.parse_args()))
