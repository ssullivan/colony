"""Train on assigned action outcomes with whole-block held-out checks."""
import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np

from window_audit import observe
from window_model import features,FEATURES,predict
from window_panel import TRAIN,check,digest


def fit(rows):
    x = np.array([features(r['event'],r['option']) for r in rows])
    mean,scale = x.mean(0),np.maximum(.001,x.std(0))
    z = ((x-mean)/scale).clip(-2.5,2.5)
    # Ridge residuals, regularized toward the physics forecast. All
    # attempts train the paint score. Only real impacts train time/XYZ.
    def head(inputs,targets):
        bias = targets.mean(0)
        a = inputs-inputs.mean(0)
        w = np.linalg.solve(a.T@a+max(25.,len(inputs)*.65)*np.eye(len(FEATURES)),a.T@(targets-bias))
        return w,bias-inputs.mean(0)@w
    prob = np.array([r['hit']-r['option']['raw'] for r in rows])
    hit_w,hit_b = head(z,prob)
    # A lower-variance alternative after the pilot. Retain a quarter of
    # the physical prior and heavily shrink action/geometry corrections.
    # The same coefficients are used for every action and both shapes.
    high = np.array([r['hit']-.25*r['option']['raw'] for r in rows])
    small = (np.linalg.solve(z.T@z+4*len(rows)*np.eye(len(FEATURES)),
                             z.T@(high-high.mean())))
    small[FEATURES.index('chance')] -= .75*scale[FEATURES.index('chance')]
    small_bias = high.mean()-.75*mean[FEATURES.index('chance')]
    mask = np.array(['point_cm' in r for r in rows])
    targets = np.array([[-r['eta_error'],*np.subtract(r['measured'],r['option']['point'])]
                        for r in rows if 'point_cm' in r])
    if not mask.any():
        raise ValueError('No contact supervision')
    term_w,term_b = head(z[mask],np.clip(targets,[-.6,-.25,-.25,-.25],[.6,.25,.25,.25]))
    return dict(features=FEATURES,version=1,regularized=small.tolist(),prior=float(small_bias),mean=mean.tolist(),scale=scale.tolist(),
                weights=np.column_stack([hit_w,term_w]).tolist(),bias=np.r_[hit_b,term_b].tolist(),
                use_time=True,use_point=True,use_prob=True,
                max_delay={str(k):max((r['delay'] for r in rows if r['drive']==k),default=0)
                           for k in (2,4)})


def metrics(rows):
    def pair(a):
        return np.mean(a,0).tolist() if a else [None,None]
    return dict(n=len(rows),contacts=sum(r['touched'] for r in rows),
                supervised=sum('point_cm' in r for r in rows),
                brier=pair([[(p-r['hit'])**2 for p in (r['option']['raw'],r['oof']['probability'])]
                             for r in rows]),
                time_mae_s=pair([[abs(r['eta_error']),abs(r['oof']['expected_time']-r['actual_eta'])]
                                 for r in rows if 'point_cm' in r]),
                point_mae_cm=pair([[r['point_cm'],100*np.linalg.norm(np.subtract(
                    r['oof']['expected_point'],r['measured']))] for r in rows if 'point_cm' in r]))


def regularize(model):
    w = np.array(model['weights'])
    w[:,0] = model['regularized']
    return dict(model,weights=w.tolist(),bias=[model['prior'],*model['bias'][1:]])


def train(rows):
    blocks = list(dict.fromkeys(r['block'] for r in rows))
    if len(blocks)<4:
        raise ValueError('Need four or more independent blocks')
    for fold in range(4):
        hold = set(blocks[fold::4])
        model = fit([r for r in rows if r['block'] not in hold])
        alternate = regularize(model)
        for r in rows:
            if r['block'] in hold:
                r['oof'] = predict(model,r['event'],[r['option']])[0]
                r['conservative'] = predict(alternate,r['event'],[r['option']])[0]
    score = metrics(rows)
    model = fit(rows)
    scores = dict(raw=score['brier'][0],ridge=score['brier'][1],
                  conservative=float(np.mean([(r['conservative']['probability']-r['hit'])**2 for r in rows])))
    if scores['conservative']<min(scores['ridge'],scores['raw']):
        model = regularize(model)
        for r in rows:
            r['oof'] = r['conservative']
        score = metrics(rows)
    for name,metric in [('prob','brier'),('time','time_mae_s'),('point','point_mae_cm')]:
        before,after = score[metric]
        model['use_'+name] = after<before
    return model,dict(overall=score,brier=scores,torus_prediction=metrics([r for r in rows if r['ring']]),
                      by_action={k:metrics([r for r in rows if r['arm']==k]) for k in 'AWF'})


def run(path,roots,dest):
    manifest = json.loads(path.read_text())
    check(manifest)
    cases,seen,prefixes,parents = [],[],[],set()
    for root in roots:
        spec,samples,checks = observe(root,True)
        part = spec['window_part']
        if (part not in TRAIN or part in seen or spec['decision_manifest']!=digest(path)
                or spec['tasks']!=manifest['parts'][part]):
            raise ValueError('Expected disjoint, recorded development blocks')
        cases.extend(samples)
        prefixes.extend(checks)
        parents.add(spec['steering_hash'])
        seen.append(part)
    if len(parents)!=1 or set(seen) not in (set(TRAIN),set(TRAIN[:2])):
        raise ValueError('Use the entire pilot or all training parts')
    rows = [r for r in cases if r['visible'] and
            ((r['arm']=='A' and r['reason']=='observe') or r['reason']=='matched action')]
    model,report = train(rows)
    model.update(blocks=sorted(set(r['block'] for r in cases)),parent=parents.pop(),manifest=digest(path))
    report.update(exposures=sum(prefixes),matched=len(prefixes),reasons=Counter(r.get('reason') for r in cases),
                  parts=seen,settings={k:v for k,v in model.items() if k.startswith('use_')})
    for subset in ('all','torus','sphere'):
        group = [r for r in cases if subset=='all' or r['ring']==(subset=='torus')]
        report[subset] = {}
        for arm in 'AWF':
            pool = [r for r in group if r['arm']==arm]
            report[subset][arm] = dict(attempts=len(pool),marks=sum(r['hit'] for r in pool),
                                      touches=sum(r['touched'] for r in pool),
                                      assigned=sum(r.get('reason')=='matched action' for r in pool),
                                      glided=sum(r['gliding']>0 for r in pool),
                                      premature=sum(r['premature'] for r in pool))
    dest.mkdir(parents=True,exist_ok=False)
    for file,obj in [('report',report),('model',model),('outcomes',cases)]:
        (dest/(file+'.json')).write_text(json.dumps(obj,allow_nan=False,indent=2))
    print(report['overall'],report['settings'],report['torus'])


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest',type=Path)
    parser.add_argument('dest',type=Path)
    parser.add_argument('roots',type=Path,nargs='+')
    args = parser.parse_args()
    run(args.manifest,args.roots,args.dest)
