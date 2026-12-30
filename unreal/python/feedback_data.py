"""Offline labels for future steering, arrival and the first physical surface point."""
from pathlib import Path
import json
import numpy as np

from contact_feedback import PARENTS,encode
from contact_review import axes,pose_log
from propulsion_report import events
from rotation_panel import BLOCK_MASK
from rotation_report import report,error_deg
from surface_aim import unit,DT


def heading_targets(frames,k,l):
    """Heading change through the next half second, before any collision impulse."""
    a = axes(frames[k][1:])[0]
    b = axes(frames[l][1:])[0]
    return b[1:]-a[1:]


def example_rows(rows,trial,patch,frames,hits):
    # Use the same causal signals available just before issuing a command.
    # Sample only from the committed approach. The final exposure has no
    # later, pre-collision heading observation and is excluded.
    eligible = [j for j,row in enumerate(rows[:-1]) if
                row['prediction'].get('feedback_input',{}).get('phase')=='launch']
    if not eligible:
        return []
    times = np.unique(np.rint(np.linspace(0,len(eligible)-1,min(16,len(eligible)))).astype(int))
    end = rows[-1]['ack']
    touched = bool(trial['touched'])
    if touched!=(end in hits) or touched!=(end in patch):
        raise ValueError('Incomplete callback or missing first touch')
    point = patch[end][1:4]*.01 if touched else None
    out = []
    for n in times:
        j = eligible[n]
        row = rows[j]
        t = row['prediction']['feedback_input']
        if t['tick']!=j:
            raise ValueError('Mismatched exposure index')
        tail,fin = (rows[j-1]['action'][0],rows[j-1]['fin']) if j else (0.,0.)
        x,anchor = encode(t,tail,fin)
        k = row['ack']
        later = min(j+10,len(rows)-1)
        turn = heading_targets(frames,k,rows[later]['ack'])
        eta = float(hits[end][0]-frames[k][0]) if touched else None
        if eta is not None and not 0.<eta<=(len(rows)-j)*DT+.002:
            raise ValueError('Invalid time to collision')
        out.append(dict(seed=trial['seed'],arm=trial['arm'],tick=j,commit=bool(n==0),
                        x=x.tolist(),anchor=anchor.tolist(),turn=turn.tolist(),forward=t['forward'],
                        later_heading=axes(frames[rows[later]['ack']][1:])[0].tolist(),
                        axis_step=t['axis_step'],goal_heading=unit(np.subtract(t['goal'],t['position'])).tolist(),
                        ahead_ticks=later-j,touched=touched,point=point.tolist() if touched else None,
                        eta=eta,scheduled=t['eta'],entry=t['entry'],ring=trial['shape']==193,
                        feedback=row['prediction'].get('feedback')))
    return out


def collect(root,training):
    root = Path(root)
    spec = json.loads((root/'experiment.json').read_text())
    if not spec.get('steering_study') or ('steering_model' in spec)==training:
        raise ValueError('Expected separate steering collection and paired evaluation folders')
    if training and spec['order']!=['C']:
        raise ValueError('Training requires frozen combined trajectories only')
    scored = report(root)
    text = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
    _,patch,_,_ = events(text)
    frames,hits = pose_log(text)
    episodes = []
    for trial in scored['trials']:
        name = f"{trial['seed']}-{trial['arm']}.json"
        rows = json.loads((root/name).read_text())['diagnostic']
        examples = example_rows(rows,trial,patch,frames,hits)
        episodes.append(dict(seed=trial['seed'],arm=trial['arm'],path=trial['path'],
                             block=trial['seed']&BLOCK_MASK,touched=trial['touched'],
                             marked=trial['marked'],examples=examples))
    return {k:spec[k] for k in PARENTS},episodes,scored


def metrics(rows):
    """Per-swim averages, so prolonged recoveries cannot dominate the score."""
    columns = {}
    def add(key,r,v):
        columns.setdefault(key,{}).setdefault(r['seed'],[]).append(float(v))
    for r in rows:
        p = r['prediction']
        add('reach_brier',r,(p['reach']-r['touched'])**2)
        add('hold_turn_error',r,np.linalg.norm(r['turn']))
        add('learned_turn_error',r,np.linalg.norm(np.subtract(r['turn'],p['turn_yz'])))
        if 'later_heading' in r:
            forward = np.array(r['forward'])
            yz = forward[1:]+p['turn_yz']
            expected = unit(np.array([np.sign(forward[0])*np.sqrt(max(0.,1.-yz@yz)),*yz]))
            add('fixed_heading_deg',r,error_deg(forward,r['later_heading']))
            rate = unit(forward+r['ahead_ticks']*np.asarray(r['axis_step']))
            add('constant_rate_deg',r,error_deg(rate,r['later_heading']))
            add('instant_aim_deg',r,error_deg(r['goal_heading'],r['later_heading']))
            add('learned_heading_deg',r,error_deg(expected,r['later_heading']))
        if not r['touched']:
            continue
        def angle(v):
            a = np.asarray(v).copy()
            if r['ring']:
                a[0] = 0.
            return unit(a)
        add('scheduled_mae_ms',r,1000.*abs(r['eta']-r['scheduled']))
        add('learned_mae_ms',r,1000.*abs(r['eta']-p['remaining_s']))
        actual = angle(r['point'])
        for name,field in (('prior','anchor'),('learned','contact_m')):
            raw = r[field] if name=='prior' else p[field]
            add(name+'_cm',r,100.*np.linalg.norm(np.subtract(raw,r['point'])))
            if r['entry'] is not None:
                add(name+'_degrees',r,error_deg(actual,angle(raw)))
    result = dict(swims=len({r['seed'] for r in rows}),frames=len(rows))
    for name,d in columns.items():
        result[name] = float(np.mean([np.mean(v) for v in d.values()]))
        if name=='prior_cm':
            result['contacts'] = len(d)
        if name=='prior_degrees':
            result['angle_pairs'] = len(d)
    return result
