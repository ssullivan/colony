"""Generate offline comparative swim timelines from saved eyes, commands and worker labels."""
import argparse
from base64 import b64encode
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image
from projection import Vision
from propulsion_report import events,score
from propulsion_view import eye_outline
from rotation_report import trace,report,anticipated_hit
from strategic import DT


def picture(pair):
    stream = BytesIO()
    Image.fromarray(np.hstack(pair)).save(stream,format='PNG',compress_level=1)
    return b64encode(stream.getvalue()).decode('ascii')


def pack(row,point,vision,eyes,radii):
    p = row['prediction']
    point.update(outlines=[],radius=p.get('observed_radius'),uncertainty=p.get('variance'),
                 aim=p.get('meeting_point',p.get('goal')),
                 window=p.get('window_s'),
                 predicted=p.get('forecast_normal'),entry=p.get('impact_normal'),
                 margin=p.get('stopping_margin'),glide=row['glide'],escape=row['escape'],
                 quality=p.get('mark_quality'),period=p.get('period'),
                 pulse_cm=float(radii[row['ack']][0]) if row['ack'] in radii else None)
    if eyes is not None:
        point['eyes'] = picture(eyes)
        for field in ('coarse_boxes','boundary','recovered_rim'):
            for side,box in enumerate(p.get(field,[])):
                for segment in eye_outline(box,vision):
                    point['outlines'].append([field,(segment+[256*side,0]).round(1).tolist()])
    return point


def build(root,out,reference=None):
    spec = json.loads((root/'experiment.json').read_text())
    spin = spec['rotating']
    data = report(root,reference) if spin else score(root)
    state,_,xyz,radii = events((root/f"worker-{spec['slot']}.log").read_text(errors='replace'))
    vision = Vision(**spec['vision'])
    template = Path(__file__).with_suffix('.html').read_text(encoding='utf-8')
    out.mkdir(parents=True,exist_ok=True)
    cases = {}
    compare = spec.get('contact_study') or 'steering_model' in spec
    if compare:
        from contact_review import pose_log,trial_audit
        log = (root/f"worker-{spec['slot']}.log").read_text(errors='replace')
        frames_at,impacts_at = pose_log(log)
        patch = events(log)[1]
    featured = None
    for trial in data['trials']:
        seed,arm = trial['seed'],trial['arm']
        cases.setdefault(seed,{})[arm] = trial
        for w in trial.get('waits',[]):
            if anticipated_hit(trial) and w['anticipated'] and w['reacquired']:
                featured = max(featured or (0,0,''),(w['slow_s'],seed,arm))
    first = featured[1] if featured else next(iter(cases))
    pages = {k:('index.html' if k==first else f'{k}.html') for k in cases}
    menu = [[pages[k],k,next(iter(group.values()))['path']] for k,group in cases.items()]
    if compare:
        compact = []
        decisions = {}
        initial_ms = {}
        if spec.get('window_part') in ('adv-test','adv-motor','adv-sweep','adv-fast'):
            for seed in cases:
                for arm in ('Q','Z','Y'):
                    if arm not in cases[seed]:
                        continue
                    frames = json.loads((root/f'{seed}-{arm}.json').read_text())['diagnostic']
                    event = next((f['prediction']['window'] for f in frames if 'window' in f['prediction']),None)
                    if event and event['options']:
                        selected = event['options'][event['chosen']]
                        decisions.setdefault(seed,{})[arm] = dict(drive=selected['drive'],delay=selected['delay'])
                        if spec['window_part']=='adv-fast':
                            baseline = json.loads((root/f'{seed}-K.json').read_text())['diagnostic']
                            j = event['tick']
                            initial_ms[seed] = dict(K=baseline[j]['control_ms'],Y=frames[j]['control_ms'])
            if initial_ms:
                for a in ('K','Y'):
                    summary = data['comparison'][a]
                    ticks = [v[a] for v in initial_ms.values()]
                    vertical = [v[a] for seed,v in initial_ms.items() if cases[seed][a]['path']=='spinRingV']
                    summary['proposal_p95'] = float(np.percentile(ticks,95))
                    summary['proposal_late'] = sum(t>summary['budget_ms'] for t in ticks)
                    if vertical:
                        summary['vertical_p95'] = float(np.percentile(vertical,95))
        for page,seed,path in menu:
            arms = {a:{k:t.get(k) for k in ('marked','touched','error_deg','p95_ms')}
                    for a,t in cases[seed].items()}
            if seed in initial_ms:
                for a in arms:
                    arms[a]['initial_ms'] = initial_ms[seed][a]
            varied = next(iter(cases[seed].values())).get('translation_period_s',6.4)!=6.4
            compact.append(dict(page=page,seed=seed,path=path,arms=arms,varied=varied,
                                decision=decisions.get(seed)))
        shadow = None
        if 'steering_model' in spec and not spec.get('decision_part'):
            from feedback_report import review
            audit_file = root/'feedback_report.json'
            if not audit_file.exists():
                audit_file.write_text(json.dumps(review(root),indent=2,allow_nan=False))
            check = json.loads(audit_file.read_text())
            if check['trained_model']!=spec['steering_hash'] or check['comparison']!=data['comparison']:
                raise ValueError('Regenerate feedback_report.json for these recordings')
            shadow = check['prediction']['C']['launch']
        summary = json.dumps(dict(summary=data['comparison'],cases=compact,shadow=shadow,
                                  study=spec.get('decision_part')),allow_nan=False)
        layout = Path(__file__).with_name('contact_comparison.html').read_text(encoding='utf8')
        (out/'comparison.html').write_text(layout.replace('/*SUMMARY*/',summary),encoding='utf8')
    audit = []
    for seed,group in cases.items():
        streams = {}
        # Offline reference from the identical, pre-intervention exposure.
        reference_rows = (json.loads((root/f'{seed}-K.json').read_text())['diagnostic']
                          if spec.get('window_part') in ('adv-sweep','adv-fast') else None)
        order = tuple('LCNGKJ') if spec.get('steering_study') else ('L','P','S','C')
        if spec.get('window_part'):
            order = tuple(spec['arms'])
        for arm in (order if compare or spec.get('steering_study') else ('H','R','W','B','V','L')):
            if arm not in group:
                continue
            trial = group[arm]
            file = root/f'{seed}-{arm}.json'
            rows = json.loads(file.read_text())['diagnostic']
            frames = np.load(file.with_suffix('.npy'),mmap_mode='r',allow_pickle=False) if file.with_suffix('.npy').exists() else None
            if frames is not None and len(frames)!=len(rows):
                raise ValueError(f'Incomplete images in {file}')
            if trial['touched']:
                rows = rows[:round(trial['first_s']/DT)]
            points = trace(rows,state,xyz,ring=spin and trial['shape']==193)
            if compare:
                trial['contact'] = trial_audit(trial,rows,xyz,state,patch,frames_at,impacts_at)
                if spec.get('steering_study'):
                    from decision_audit import expand
                    expand(trial['contact'],trial,rows,state,frames_at)
                for j,(point,row) in enumerate(zip(points,rows)):
                    point['decision'] = row['prediction'].get('decision')
                    w = row['prediction'].get('window')
                    if w is not None:
                        from window_model import finalists
                        point['prospective'] = dict(w,alternatives=[
                            dict(w['options'][i],selected=i==w['chosen'])
                            for i in finalists(w['options'])])
                        del point['prospective']['options']
                        if arm=='Y' and w.get('ring') and w['options']:
                            ref = reference_rows[j]
                            if ref['pose']!=row['pose'] or ref['sensors']!=row['sensors']:
                                raise ValueError('Different steering reference exposure')
                            state_at_j = ref['prediction'].get('sector_guidance')
                            if state_at_j and state_at_j['source']=='sector':
                                from surface_aim import extrapolate
                                for o in point['prospective']['alternatives']:
                                    ahead = o.get('resweep',o)['eta']
                                    if ahead is not None:
                                        o['steering_paint'] = extrapolate(np.array(state_at_j['mark']),
                                            np.array(state_at_j['omega']),ahead).tolist()
                    point['sector'] = row['prediction'].get('sector_guidance')
                    point['selected'] = row['prediction'].get('selected_entry')
                    if 'feedback' in row['prediction']:
                        from surface_aim import extrapolate,unit
                        source = row['prediction']['feedback_input']
                        pred = row['prediction']['feedback']
                        location = np.array(pred['contact_m'])
                        if source['ring']:
                            location[0] = 0.
                        mark = None
                        paint = point['sector'] or source
                        if paint['mark'] is not None:
                            mark = extrapolate(np.array(paint['mark']),np.array(paint['omega']),
                                               pred['remaining_s']).tolist()
                        from feedback_data import heading_targets
                        later = min(len(rows)-1,j+10)
                        observed = heading_targets(frames_at,row['ack'],rows[later]['ack']) if later>j else None
                        point.update(feedback=pred,feedback_mark=mark,feedback_normal=unit(location).tolist(),
                                     observed_turn=None if observed is None else observed.tolist(),
                                     turn_span=(later-j)*DT)
            closest = int(np.argmin([x['range_m'] for x in points]))
            end = len(rows)-1 if trial['touched'] else closest
            recent = points[max(0,end-79):end+1]
            # Action alignment uses the worker's acknowledgment at exposure.
            # The action based on that image drives the next 50 ms step.
            audit.append(dict(seed=seed,arm=arm,path=trial['path'],closest_s=closest*DT,
                              end_s=(end+1)*DT,touched=trial['touched'],frames=len(recent),
                              wait_labels=sum(p['phase']=='wait' for p in recent),
                              wait_brakes=sum(p['wait'] for p in recent),
                              fixes=sum(p['fix'] for p in recent),active=sum(p['active'] for p in recent),
                              last_age=recent[-1]['age'],last_error=recent[-1]['error']))
            items = [pack(row,p,vision,None if frames is None else frames[i],radii)
                     for i,(row,p) in enumerate(zip(rows,points))]
            streams[arm] = dict(result=trial,frames=items,closest=closest)
        document = dict(seed=seed,menu=menu,spin=spin,arms=streams,dt=DT,timing=data['summary'],
                        decision=spec.get('decision_part'),
                        initial=featured[2] if featured and seed==first else spec.get('default_arm','B' if 'B' in group else 'H'))
        payload = json.dumps(document,allow_nan=False,separators=(',',':')).replace('<',r'\u003c')
        (out/pages[seed]).write_text(template.replace('/*DATA*/',payload),encoding='utf-8')
    (out/'diagnostics.json').write_text(json.dumps(audit,indent=2,allow_nan=False))
    print(root,len(cases),'pages',len(audit),'swims',out/'index.html',flush=True)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('root',type=Path)
    cli.add_argument('out',type=Path)
    cli.add_argument('--reference',type=Path)
    args = cli.parse_args()
    build(args.root,args.out,args.reference)
