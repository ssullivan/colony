"""Offline only. Audit Unreal geometry and score first contact, never proximity."""
import argparse
from collections import Counter,defaultdict
import json
from pathlib import Path
import numpy as np
from control_budget import control_timing
from actuation_study import verify,tokens
from score_tracker import first_touches,timed_outcome,impact_log,impacts,verify_motion


def body_report(root):
    data = json.loads((root/'body.json').read_text())
    out = []
    for r in data:
        x = np.array(r['xyz'])
        kind = r['kind']
        cfg = r['change'] or r['profile']
        # Independent reference from the worker's force balance on a level
        # straight, plus measured drift and speed from logged hull positions.
        flow = .04*np.sin(x[-1,2]/3.)+.01*cfg[2]
        top = flow+(np.sqrt(.55**2+4*.7*2.1*cfg[1]/cfg[0])-.55)/1.4
        row = dict(arm=r['arm'],kind=kind,drag=r['profile'][0],end_mps=r['speed'],
                   drift_cm=100*abs(x[-1,1]),command_mse=r['effort'])
        samples = r['samples']
        if kind in ('max','step'):
            row.update(top=top,utilization=r['speed']/top,error=abs(r['predicted']/top-1.))
            if kind=='step':
                # First sample after which all subsequent estimates stay within 5%.
                err = np.array([abs(s['full_mps']/top-1.) for s in samples[70:]])
                row['adapt_ms'] = int((np.flatnonzero(err>=.05)[-1]+1)*50) if np.any(err>=.05) else 0
        if kind=='turn':
            # Match course_probe. The reference line passes through the hull
            # at release and follows the commanded 0.9 radian heading.
            xy = x[20:,:2]-x[20,:2]
            cross = xy@np.array([-np.sin(.9),np.cos(.9)])
            row.update(drift_cm=100*abs(cross[-1]),peak_cm=100*abs(cross).max())
        if kind in ('coast','reverse','brake'):
            row.update(one_second_m=x[60,0]-x[40,0],max_advance_m=x[40:,0].max()-x[40,0],
                       predicted_stop=samples[40]['stop_m'],predicted_coast=samples[40]['glide_m'])
        out.append(row)
    return out


def events(text):
    state,patch,labels,radii = {},{},{},{}
    ack = None
    for line in text.splitlines():
        if 'CORAL_SCORE ' in line:
            ack = int(line.split('CORAL_SCORE ')[1].split()[0])
        if 'PATCH_TOUCH ' in line:
            patch.setdefault(ack,np.array(line.split('PATCH_TOUCH ')[1].split(),float))
        for tag,d in [('PATCH_STATE ',state),('OPEN_LABEL ',labels),('MULTI_RADIUS ',radii)]:
            if tag in line:
                k,*v = line.split(tag)[1].split()
                d[int(k)] = np.array(v,float)
    return state,patch,labels,radii


def surface(event,cutoff,ring=False,*,spike_local=None,solid=None):
    hit,*rest = event
    pos,mark = np.array(rest).reshape(2,3)
    radial = np.linalg.norm(pos)
    if abs(np.linalg.norm(mark)-1.)>.0001:
        raise ValueError('Invalid mark direction')
    if ring:
        # Actual triangle mesh, major radius .78 and tube .22 of 42.5 cm.
        tube = np.hypot(np.linalg.norm(pos[1:])-.78*42.5,pos[0])
        if abs(tube-.22*42.5)>2. or abs(mark[0])>.0001:
            raise ValueError(f'Impact off the painted torus: {tube:.3f} cm')
        pos = np.array([0.,pos[1],pos[2]])
    elif solid is not None:
        from spiky import validate_solid
        validate_solid(*solid,pos,mark)
    elif spike_local is not None:
        from spiky import validate
        validate(spike_local,pos,mark)
    elif not 37.<radial<48.:
        raise ValueError('Invalid point on rotating sphere')
    angle = np.arccos(np.clip(pos@mark/np.linalg.norm(pos),-1.,1.))
    if bool(hit)!=(angle<=cutoff) and abs(angle-cutoff)>1.e-5:
        raise ValueError('Inconsistent paint and impact')
    # Keep saved swims readable by the restricted PyTorch loader. NumPy
    # scalars would need an extra deserializer even for a single number.
    return dict(marked=int(hit),error_deg=float(np.degrees(angle)),impact_radius_cm=float(radial))


def patch_history(span,state):
    """Offline age of the last mark estimate and guidance at first contact."""
    fixes = [i for i,x in enumerate(span) if 'patch_normal' in x['prediction']]
    active = [i for i,x in enumerate(span) if 'patch_omega' in x['prediction']]
    end = len(span)-1
    result = dict(guided_at_touch=bool(active and active[-1]==end))
    if fixes:
        result['last_fix_s'] = .05*(end-fixes[-1])
    if active:
        j = active[-1]
        result['last_guidance_s'] = .05*(end-j)
        prior = [i for i in fixes if i<=j]
        if prior:
            from surface_aim import extrapolate
            i = prior[-1]
            normal = np.array(span[i]['prediction']['patch_normal'])
            guidance = span[j]['prediction']
            fitted = guidance.get('predicted_mark',guidance.get('memory_mark'))
            if fitted is not None:
                normal,i = np.asarray(fitted),j
            omega = np.array(guidance['patch_omega'])
            predicted = extrapolate(normal,omega,(end-i)*.05)
            truth = state[span[end]['ack']][:3]
            result['forecast_error_deg'] = float(np.degrees(np.arccos(np.clip(predicted@truth,-1.,1.))))
    return result


def outline_check(span,labels,radii):
    # Keep truth on the audit side. Bin by actual center range rather
    # than the fish's own (possibly biased) estimate of that range.
    bins = {k:[] for k in (1,2,3)}
    pixels = defaultdict(list)
    for row in span:
        ack = row['ack']
        xyz = labels[ack]
        distance = np.linalg.norm(xyz[3:]-xyz[:3])/100.
        if not 1.<=distance<4.:
            continue
        p = row['prediction']
        observed = 'observation' in p
        full = bool(p.get('shape_in_frame'))
        fitted = 'disk_radius' in p
        # A unique candidate in each eye removes association ambiguity
        # in old recordings. Bin by estimated diameter on the 256 grid.
        peaks = [[v for v in eye if v[3]>=.18] for eye in p.get('peaks',[])]
        if full and len(peaks)==2 and all(len(eye)==1 for eye in peaks):
            diameter = sum(eye[0][2] for eye in peaks)
            offset = max(np.hypot(eye[0][0]-127.5,eye[0][1]-127.5) for eye in peaks)
            if offset<40.:
                pixels[int(diameter//8)*8].append(fitted)
        true = radii[ack][0]
        bins[int(distance)].append((observed,full,fitted,
                                    abs(100*p.get('observed_radius',0.)-true),
                                    abs(100*p.get('disk_radius',0.)-true)))
    def stats(items):
        out = dict(frames=len(items),observed=sum(v[0] for v in items),
                   full=sum(v[1] for v in items),fitted=sum(v[2] for v in items))
        for key,i in (('box',1),('outline',2)):
            err = [v[i+2] for v in items if v[i]]
            out[key+'_median_cm'] = float(np.median(err)) if err else None
        return out
    return dict(overall=stats([v for group in bins.values() for v in group]),
                by_meter={k:stats(group) for k,group in bins.items()},
                central_by_diameter_px={k:dict(frames=len(v),fitted=sum(v)) for k,v in pixels.items()})


def acquisition(span,labels,radii,pulse):
    # Offline only. A fix counts toward acquisition when the estimated
    # body-relative target vector is within 50 cm for three consecutive
    # exposures. Reset the streak on missing or incorrect observations.
    lock = None
    hold = full = pooled = fits = measured = 0
    distance_errors,radius_errors = [],[]
    methods = Counter()
    for i,row in enumerate(span):
        p = row['prediction']
        if 'peaks' in p:
            if p.get('detector_px',128)==256:
                full += 1
            else:
                pooled += 1
        if 'observation' not in p:
            hold = 0
            continue
        measured += 1
        if 'boundary_method' in p:
            method = p['boundary_method']
            if method not in ('learned','geometric','coarse') or (method!='coarse')!=('boundary' in p):
                raise ValueError('Inconsistent logged boundary decision')
            methods[method] += 1
        fits += int('boundary' in p)
        ack = row['ack']
        actual = labels[ack]
        vector = (actual[3:]-actual[:3])/100.
        estimate = np.subtract(p['observation'],row['position'])
        hold = hold+1 if np.linalg.norm(estimate-vector)<=.50 else 0
        if hold>=3 and lock is None:
            lock = (i+1)*.05
        distance_errors.append(100.*abs(np.linalg.norm(vector)-np.linalg.norm(estimate)))
        if pulse:
            radius_errors.append(abs(radii[ack][0]-p['observed_radius']*100.))
    return dict(methods=dict(methods),lock_s=lock,full=full,pooled=pooled,fits=fits,observations=measured,
                range_count=len(distance_errors),range_error_cm=float(sum(distance_errors)),
                radius_count=len(radius_errors),radius_error_cm=float(sum(radius_errors)))


def score(root):
    spec = json.loads((root/'experiment.json').read_text())
    limit = spec.get('rotation_ticks',215)
    if limit!=215 and not spec['rotating']:
        raise ValueError('Only rotating tests have a configurable limit')
    records = [json.loads(line) for line in (root/'swims.jsonl').read_text().splitlines()]
    expected = [(task,arm) for i,task in enumerate(spec['tasks']) for arm in spec['order'][i%len(spec['order'])]]
    if len(expected)!=len(records):
        raise ValueError('Incomplete comparison')
    text = verify(root,[s for r in records for s in r['settings']],spec['slot'])
    touches = first_touches(text)
    by_ack = impact_log(root)
    state,patch,labels,radii = events(text)
    times = defaultdict(list)
    layouts = [line.split('MULTI_LAYOUT ')[1].split() for line in text.splitlines() if 'MULTI_LAYOUT ' in line]
    paths = [line.split('MULTI_PATH ')[1].split() for line in text.splitlines() if 'MULTI_PATH ' in line]
    if len(layouts)!=len(records) or len(paths)!=len(records):
        raise ValueError('Missing layout or target path labels')
    rows,matched,reefs = [],{},{}
    for ((seed,path,shape,mode,before,after),arm),rec in zip(expected,records):
        if (seed,path,shape,arm)!=(rec['seed'],rec['path'],rec['task'][2],rec['arm']):
            raise ValueError('Wrong trial order or target shape')
        layout = layouts[len(rows)]
        if (layout!=reefs.setdefault(seed,layout) or int(layout[0])!=seed or int(layout[-1])!=shape or
                paths[len(rows)]!=[str(seed),mode]):
            raise ValueError('Target, shape or reef did not match the schedule')
        trial = json.loads((root/f'{seed}-{arm}.json').read_text())
        obs = trial['diagnostic']
        full = [x['ack'] for x in obs]
        early = ((spec.get('contact_study') or spec.get('steering_study') or spec.get('experience') == 1)
                 and spec.get('stop_at_impact') and not spec['coral']
                 and 0<len(full)<limit and full[-1] in touches and not any(k in touches for k in full[:-1]))
        if (len(full)!=limit and not early) or rec['ticks']!=len(full) or not np.all(np.diff(full)==2):
            raise ValueError('Missing steps')
        settings = [[full[0],*tokens(mode,before)]]
        if after:
            settings.append([full[spec['change_tick']+1],*tokens(mode,after)])
        if settings!=rec['settings']:
            raise ValueError('Unexpected water schedule')
        target = np.stack([labels[k][3:] for k in full])
        spin = path.startswith('spin')
        pulse = path in ('pulse','medium')
        motion = {}
        if spin and spec.get('rotation_panel'):
            from rotation_panel import check_motion
            normals = np.array([state[k][:3] for k in full])
            np.testing.assert_allclose([state[k][3] for k in full],np.pi/7,atol=1.e-6)
            motion = check_motion(seed,mode,shape,target,normals)
            target = np.column_stack((target,normals))
        elif spin:
            np.testing.assert_allclose(np.ptp(target,axis=0),0,atol=.001)
            normals = np.array([state[k][:3] for k in full])
            np.testing.assert_allclose(np.linalg.norm(normals,axis=1),1.,atol=1.e-5)
            np.testing.assert_allclose([state[k][3] for k in full],np.pi/7,atol=1.e-6)
            axis = 2 if path in ('spin0','spin1') else 1
            omega = 2*np.pi/(6 if axis==2 else 3)*(-1 if path[-1] in '13' else 1)
            turn = np.cross(normals[:-1],normals[1:])[:,axis]
            np.testing.assert_allclose(turn,np.sin(.05*omega),atol=.0002)
            target = np.column_stack((target,normals))
        elif pulse:
            sizes = np.array([radii[k][0] for k in full])
            verify_motion(path,target,sizes)
            target = np.column_stack((target,sizes))
        elif mode!='crossings':
            verify_motion(mode,target)
        else:
            np.testing.assert_allclose(np.hypot(target[:,1],target[:,2]-450.),95.,atol=.01)
            velocity = abs(np.diff(np.unwrap(np.arctan2(target[:,1],target[:,2]-450.))))
            expected_rate = 2*np.pi*(1.6 if path.startswith('fast_') else 1.)/(6.2+.35*((seed>>12)%8))
            ramp = .75 if 'accelerate' in path else -.75 if 'decelerate' in path else 0.
            np.testing.assert_allclose(velocity/.05,expected_rate*(1+ramp*(2*(np.arange(214)+1.5)/215.-1)),atol=.015)
        reference = matched.setdefault(seed,target)
        common = min(len(reference),len(target))
        np.testing.assert_allclose(target[:common],reference[:common],rtol=0.,atol=.01)
        if len(target)>common:
            matched[seed] = target
        all_impacts = impacts(trial,by_ack)
        first = next((i for i,k in enumerate(full) if k in touches),None)
        span = obs[:None if first is None else first+1]
        cost = [x['control_ms'] for x in span]
        times[arm].extend(cost)
        obstacles = sum(kind=='obstacle' for x in span for _,kind in by_ack.get(x['ack'],()))
        out = dict(seed=seed,path=path,shape=shape,arm=arm,touched=int(first is not None),
                   obstacles=obstacles,all_obstacles=all_impacts.count('obstacle'),
                   first_s=None if first is None else (first+1)*.05,
                   p95_ms=float(np.percentile(cost,95)),mean_confidence=np.mean([x['capability']['confidence'] for x in span]),
                   decisions=dict(Counter(x['prediction'].get('strategy','short') for x in span)))
        if 'boundary' in spec:
            out['vision'] = acquisition(span,labels,radii,pulse)
        if pulse:
            out.update(timed_outcome(mode,obs,touches))
            if arm=='T':
                out['outline'] = outline_check(span,labels,radii)
        if spin:
            out.update(motion)
            fixes = [x for x in span if 'patch_normal' in x['prediction']]
            angles = [np.degrees(np.arccos(np.clip(np.dot(x['prediction']['patch_normal'],
                      state[x['ack']][:3]),-1.,1.))) for x in fixes]
            if any((k in patch)!=(k in touches) for k in full):
                raise ValueError('Impact without a corresponding surface label')
            out.update(marked=0,measurements=len(fixes),guided=sum('patch_omega' in x['prediction'] for x in span),
                       median_fix_deg=float(np.median(angles)) if angles else None)
            if 'boundary' in spec:
                out['patch_errors'] = {
                    name:[float(error) for x,error in zip(fixes,angles)
                          if ('boundary' in x['prediction'])==learned]
                    for name,learned in (('fit',True),('fallback',False))}
            if first is not None:
                out.update(surface(patch[full[first]],state[full[first]][3],ring=shape==193))
                if 'hybrid_world' in spec:
                    out.update(patch_history(span,state))
            if limit>=215:
                out.update(touched_by_215=int(first is not None and first<215),
                           marked_by_215=int(out['marked'] and first<215))
        rows.append(out)
    summary = {}
    for arm,ms in sorted(times.items()):
        group = [x for x in rows if x['arm']==arm]
        moving = [x for x in group if 'timed' not in x and 'marked' not in x]
        summary[arm] = dict(moving=len(moving),caught=sum(x['touched'] for x in moving),
                            touched=sum(x['touched'] for x in group),timed=sum(x.get('timed',0) for x in group),
                            marked=sum(x.get('marked',0) for x in group),
                            obstacle_swims=sum(x['obstacles']>0 for x in group),
                            full_obstacle_swims=sum(x['all_obstacles']>0 for x in group),
                            clean_moving=sum(x['touched'] and not x['obstacles'] for x in moving),
                            **control_timing(ms),over_80_pct=100*np.mean(np.array(ms)>80.))
    return dict(summary=summary,trials=rows)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    folder = parser.parse_args().root
    result = body_report(folder) if (folder/'body.json').exists() else score(folder)
    (folder/'report.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    if isinstance(result,list):
        for r in result:
            if r['kind'] in ('max','step'):
                print(r)
    else:
        print(json.dumps(result['summary'],indent=2))
