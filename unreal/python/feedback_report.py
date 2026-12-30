"""Matched live performance plus counterfactual predictions on unmodified C inputs."""
import argparse
import json
from pathlib import Path
import numpy as np

from contact_feedback import prepare
from feedback_data import collect,metrics
from train_contact_feedback import score_examples


def compare_predictions(model,episodes):
    # On C's unmodified trajectories compute shadow predictions, selecting
    # frames without regard to eventual success. On N replay the actual
    # inputs and check that recorded live outputs used only earlier data.
    results = {}
    for arm in ('C','N'):
        samples = score_examples(model,[e for e in episodes if e['arm']==arm])
        if arm=='N':
            for row in samples:
                if row['feedback'] is None:
                    raise ValueError('Missing neural prediction during launch')
                for k,v in row['prediction'].items():
                    np.testing.assert_allclose(row['feedback'][k],v,atol=1.e-6,rtol=1.e-6,
                                               err_msg=f"Live predictor disagrees on seed {row['seed']} / {k}")
        results[arm] = dict(launch=metrics([r for r in samples if r['commit']]),
                            approach=metrics(samples))
    return results


def paired(trials):
    table = {}
    for t in trials:
        arms = table.setdefault(t['seed'],{})
        if t['arm'] in arms:
            raise ValueError('Duplicate arm for the same swim')
        arms[t['arm']] = t
    rows = []
    for seed,arms in table.items():
        if set(arms)!={'C','L','N'}:
            raise ValueError('Incomplete three-way swim')
        row = dict(seed=seed,path=arms['C']['path'],regime='standard' if
                   arms['C']['translation_period_s']==6.4 else 'varied')
        for arm,t in arms.items():
            row[arm] = {k:t.get(k) for k in ('marked','touched','error_deg','first_s','p95_ms')}
        rows.append(row)
    summaries = {}
    for group in ['all','standard','varied','sphere','torus','spinH','spinV','spinRingH','spinRingV']:
        subset = [row for row in rows if group in ('all',row['path'],row['regime'],
                  'torus' if 'Ring' in row['path'] else 'sphere')]
        pairs = [r for r in subset if r['C']['touched'] and r['N']['touched']]
        diff = [r['N']['marked']-r['C']['marked'] for r in subset]
        def summary(a):
            return dict(marks=sum(r[a]['marked'] for r in subset),
                        contacts=sum(r[a]['touched'] for r in subset),
                        paired_median_deg=float(np.median([r[a]['error_deg'] for r in pairs]))
                        if pairs and a in ('C','N') else None)
        summaries[group] = dict(cases=len(subset),L=summary('L'),C=summary('C'),N=summary('N'),
                                common_touches=len(pairs),gains=diff.count(1),losses=diff.count(-1))
    return rows,summaries


def review(root):
    parent,episodes,data = collect(root,training=False)
    spec = json.loads((root/'experiment.json').read_text())
    model = spec['steering_model']
    prepare(model)
    if model['parents']!=parent:
        raise ValueError('Mismatched parent controller')
    predicted = compare_predictions(model,episodes)
    rows,groups = paired(data['trials'])
    adjustment,costs = [],[]
    parity = []
    late = {a:[] for a in spec['arms']}
    for t in data['trials']:
        if t['p95_ms']>spec['budget_ms']:
            late[t['arm']].append(t['seed'])
        if t['arm']!='N':
            continue
        frames = json.loads((root/f"{t['seed']}-N.json").read_text())['diagnostic']
        control = json.loads((root/f"{t['seed']}-C.json").read_text())['diagnostic']
        first = next((i for i,row in enumerate(frames)
                      if np.linalg.norm(row['prediction'].get('feedback',{}).get('adjust_m',[]))>0.),len(frames))
        change = next((i for i,(a,b) in enumerate(zip(frames,control)) if a['action']!=b['action']),None)
        parity.append(dict(seed=t['seed'],first_adjustment=None if first==len(frames) else first,
                           first_different_command=change,
                           identical_prefix=all(a['action']==b['action'] for a,b in zip(frames[:first],control))))
        for row in frames:
            p = row['prediction'].get('feedback')
            if p is not None:
                change = np.linalg.norm(p['adjust_m'])
                if change>.120001:
                    raise ValueError('Aim limit exceeded')
                adjustment.append(float(change))
                costs.append(p['ms'])
    if not costs:
        raise ValueError('No steering predictions made')
    active = [v for v in adjustment if v>0.]
    inference = dict(calls=len(costs),active=len(active),p95_ms=float(np.percentile(costs,95)),
                     median_cm=100*float(np.median(active)) if active else None,
                     max_cm=100*max(adjustment))
    # Keep correlated shape and direction cases together when assessing
    # sensitivity to one starting phase. This is descriptive, not a confidence interval.
    blocks = [rows[j:j+4] for j in range(0,len(rows),4)]
    deltas = [sum(r['N']['marked']-r['C']['marked'] for r in block) for block in blocks]
    stability = dict(gain_by_block=deltas,
                     leave_one_block_out_pp=[100*(sum(deltas)-v)/(len(rows)-4) for v in deltas]
                     if len(rows)>4 else [])
    return dict(groups=groups,cases=rows,comparison=data['comparison'],prediction=predicted,
                command_parity=parity,stability=stability,
                over_budget_seeds=late,inference=inference,trained_model=spec['steering_hash'])


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    args = parser.parse_args()
    data = review(args.root)
    (args.root/'feedback_report.json').write_text(json.dumps(data,indent=2,allow_nan=False))
    print(data['groups']['all'])
    print(data['prediction']['C']['launch'])
    print(data['inference'])
