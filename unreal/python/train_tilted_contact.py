"""Fit contact-time residuals on distinct, stationary oblique Unreal swims."""
import argparse
import json
from pathlib import Path
import numpy as np

from rotation_report import report
from tilted_contact import FEATURES,PARENTS,inputs
from strategic import DT


def fit(x,y):
    # Regularize the four sensor features strongly on a small panel. Keep a
    # weak zero-bias prior and limit the influence of long recovery maneuvers.
    reg = np.diag([1.,3.,3.,3.,3.])
    beta = np.zeros(x.shape[1])
    for _ in range(8):
        w = np.minimum(1.,.35/np.maximum(abs(y-x@beta),1.e-8))
        beta = np.linalg.solve((x.T*w)@x+reg,(x.T*w)@y)
    return beta


def train(root,dest):
    spec = json.loads((root/'experiment.json').read_text())
    if (spec.get('rotation_panel')!='oblique' or spec['order']!=['B'] or 'rotation_timing' in spec):
        raise ValueError('Use only uncorrected stationary oblique swims')
    records = report(root)['trials']
    examples = []
    for r in records:
        launch = r['schedule']
        if launch.get('timing_error_s') is None:
            continue
        seed = r['seed']
        rows = json.loads((root/f'{seed}-B.json').read_text())['diagnostic']
        p = rows[round(launch['commit_s']/DT)]['prediction']
        if 'patch_omega' not in p:
            continue
        x = inputs(launch['planned_contact_s']-launch['commit_s'],p['patch_omega'],p['mark_radius'])
        examples.append(dict(seed=seed,x=x.tolist(),error_s=launch['timing_error_s']))
    if len(examples)<5:
        raise ValueError('Not enough independent first touches for timing calibration')
    x = np.asarray([r['x'] for r in examples])
    y = np.asarray([r['error_s'] for r in examples])
    predicted = []
    for i in range(len(y)):
        keep = np.arange(len(y))!=i
        predicted.append(float(np.clip(x[i]@fit(x[keep],y[keep]),-.4,.65)))
    weights = fit(x,y)
    metrics = dict(examples=len(y),baseline_mae_s=float(np.mean(abs(y))),
                   leave_one_swim_out_mae_s=float(np.mean(abs(y-predicted))))
    data = dict(version=1,features=FEATURES,parents={k:spec[k] for k in PARENTS},
                training_seeds=[r['seed'] for r in records],weights=weights.tolist(),metrics=metrics)
    dest.parent.mkdir(exist_ok=True,parents=True)
    with dest.open('x') as f:
        json.dump(data,f,indent=2,allow_nan=False)
    (dest.parent/'labels.json').write_text(json.dumps(examples,indent=2))
    print(dest,metrics,weights)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    train(args.root,args.output)
