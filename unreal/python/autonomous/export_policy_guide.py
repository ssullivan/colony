"""Publish paired eyes and measured motion from the matched full-policy swims."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
from PIL import Image

from propulsion_report import events
from .benchmark import ROOT
from .outer_audit import clocks, worker_log
from .replay import recordings
from .surface_report import BLIND_MODELS, FINISH_MODELS, check_blackout

BLACKOUT_PAIRS = tuple(f'pairs-transfer-{arm}.json' for arm in BLIND_MODELS[1:])


def motion(positions, times):
    """Meters to target center and speed over the preceding camera interval."""
    dt = np.diff(times)
    if not np.allclose(dt, .05, atol=1e-5):
        raise ValueError('Nonuniform camera interval')
    fish, target = np.split(positions / 100., 2, axis=1)
    speed = np.linalg.norm(np.diff(fish, axis=0), axis=1) / dt
    return dict(speed=[None, *speed.round(4).tolist()],
                distance=np.linalg.norm(target-fish, axis=1).round(4).tolist())


def export(out, reference, student, *, period=None):
    if period:
        with (ROOT/'horizon-matched.csv').open() as f:
            selected = {int(r['seed']):r for r in csv.DictReader(f)
                        if r['period']==period and r['evidence']=='live'}
        arms = [('follow',reference),('horizon',student)]
        scores = {(arm,seed):dict(shape=r['shape']+'-'+str(seed),seconds=r[arm+'_seconds'],
                                 terminal=r[arm+'_terminal']) for seed,r in selected.items() for arm,_ in arms}
    else:
        with (ROOT/'full-policy-live.csv').open() as f:
            scores = {(r['arm'], int(r['seed'])): r for r in csv.DictReader(f)}
        arms = [('guided',reference),('stereo_extended',student)]
    publish(out,arms,scores,len(selected) if period else 5,
            f'pairs-{period}.json' if period else 'pairs.json')


def comparisons(out, panels, *, speed=False, detail=False, velocity=False, capacity=False,
                deadline=False, memory=False, radial=False, recovery=False, clocks=False,transfer=False,new_starts=False,
                shapes=None, seeds=None):
    """Only include scored reruns paired with the complete original task."""
    arms, scores = [], {}
    for panel in panels:
        with (panel/'shapes.csv').open() as f:
            rows = {int(r['seed']):r for r in csv.DictReader(f) if not shapes or r['shape'] in shapes}
        arm, = {e['arm'] for e in recordings(panel)}
        allowed = ('glimpse','rapid','entry','aligned') if speed else ('horizon','glimpse','tangent')
        if detail:
            allowed = ('arc_cube','glimpse','paint_detail')
        if velocity:
            allowed = ('arc_38','velocity_arc')
        if deadline:
            allowed = ('arc_cube','deadline')
        if memory:
            allowed = ('glimpse','memory_split')
        if radial:
            allowed = ('glimpse','radial_entry','rim_entry')
        if transfer:
            allowed = ('glimpse','rim_entry','landing','joint','corner','return_arc','flight','hull_plan',
                       'hull_refine','hull_outline','hull_rolling','hull_calibrated','hull_fast2','hull_return',
                       'hull_windows','hull_history','hull_pose','hull_ranked','hull_update','hull_guarded',
                      'surface_plan','surface_sync','spike_margin','surface_quick','surface_turn',
                      *BLIND_MODELS)
        if recovery:
            allowed = ('memory_split','memory_recovery')
        if clocks:
            allowed = ('glimpse','clock_guided','clock_early','clock_turn','clock_motor','clock_limited','clock_risk')
        if capacity:
            allowed = ('rapid','wide_rapid','wide_lead')
        if arm not in allowed:
            raise ValueError('Unexpected comparison arm')
        arms.append((arm,panel))
        for seed,r in rows.items():
            if seeds is not None and seed not in seeds:
                continue
            if (arm,seed) in scores:
                raise ValueError('Duplicate swim')
            scores[arm,seed] = dict(r,shape=r['shape']+'-'+str(seed))
    if capacity:
        seeds = {seed for arm,seed in scores if arm=='wide_rapid'}
        if not seeds or len(scores)!=2*len(seeds):
            raise ValueError('Expected pairs with the wide network')
        return publish(out,arms,scores,len(seeds),'pairs-capacity.json',comparison=True)
    if detail:
        seeds = {seed for arm,seed in scores if arm=='paint_detail'}
        for seed in seeds:
            shape = scores['paint_detail',seed]['shape'].split('-')[0]
            baseline = {'cube':'arc_cube','cylinder':'glimpse'}[shape]
            if (baseline,seed) not in scores:
                raise ValueError('Missing steering reference')
        if not seeds or len(scores)!=2*len(seeds):
            raise ValueError('Detail models require identical starts')
        return publish(out,arms,scores,len(seeds),'pairs-detail.json',comparison=True)
    baseline = 'arc_38' if velocity else 'glimpse' if speed or memory or radial else 'horizon'
    if deadline:
        baseline = 'arc_cube'
    if recovery:
        baseline = 'memory_split'
    edge_check = radial and {arm for arm,_ in arms}=={'rim_entry','glimpse'}
    if edge_check:
        # The same starts have 60 Hz replays. Keep their textures intact.
        for row in scores.values():
            row['shape'] += '-check'
    elif radial and any(arm=='rim_entry' for arm,_ in arms):
        baseline = 'radial_entry'
    if clocks:
        baseline = 'glimpse'
    if transfer:
        baseline = 'rim_entry' if any(arm not in ('rim_entry','glimpse') for arm,_ in arms) else 'glimpse'
        if any(arm=='hull_refine' for arm,_ in arms):
            baseline = 'hull_plan'
        if any(arm=='hull_outline' for arm,_ in arms):
            baseline = 'hull_refine'
        if any(arm=='hull_rolling' for arm,_ in arms):
            baseline = 'hull_outline'
        if any(arm=='hull_calibrated' for arm,_ in arms):
            baseline = 'hull_rolling'
        if any(arm=='hull_return' for arm,_ in arms):
            baseline = 'hull_fast2'
        if any(arm=='hull_windows' for arm,_ in arms):
            baseline = 'hull_return'
        if any(arm=='hull_pose' for arm,_ in arms):
            baseline = 'hull_history'
        if any(arm=='hull_ranked' for arm,_ in arms):
            baseline = 'hull_pose'
        if any(arm in ('hull_update','hull_guarded') for arm,_ in arms):
            baseline = 'hull_ranked'
        if any(arm in ('surface_plan','surface_sync') for arm,_ in arms):
            baseline = 'glimpse' if any(arm=='glimpse' for arm,_ in arms) else 'surface_plan'
        if any(arm=='spike_margin' for arm,_ in arms):
            baseline = 'surface_sync'
        if any(arm=='surface_quick' for arm,_ in arms):
            baseline = 'spike_margin'
        if any(arm=='surface_turn' for arm,_ in arms):
            baseline = 'surface_quick'
        if any(arm=='surface_dense' for arm,_ in arms):
            baseline = 'surface_fit'
        if any(arm=='surface_clearance' for arm,_ in arms):
            baseline = 'surface_dense'
        if any(arm in ('surface_patient','surface_axes') for arm,_ in arms):
            baseline = 'surface_clearance'
        if any(arm=='surface_sparse' for arm,_ in arms):
            baseline = 'surface_axes'
        if any(arm=='surface_rapid' for arm,_ in arms):
            baseline = 'surface_sparse'
        if any(arm=='surface_finish' for arm,_ in arms):
            baseline = 'surface_rapid'
        if any(arm=='surface_reconsider' for arm,_ in arms):
            baseline = 'surface_finish'
        if any(arm=='surface_windows' for arm,_ in arms):
            baseline = 'surface_reconsider'
        if any(arm=='surface_pairs' for arm,_ in arms):
            baseline = 'surface_windows'
        if any(arm in ('surface_early','surface_flank') for arm,_ in arms):
            baseline = 'surface_pairs'
        if any(arm=='surface_inverse' for arm,_ in arms):
            baseline = 'surface_entry'
        elif any(arm=='surface_entry' for arm,_ in arms):
            baseline = 'surface_slant'
        elif any(arm=='surface_slant' for arm,_ in arms):
            baseline = 'surface_burst'
        elif any(arm=='surface_burst' for arm,_ in arms):
            baseline = 'surface_polish'
        elif any(arm in ('surface_range','surface_polish') for arm,_ in arms):
            baseline = 'surface_peak'
        elif any(arm=='surface_peak' for arm,_ in arms):
            baseline = 'surface_diagonal'
        elif any(arm=='surface_diagonal' for arm,_ in arms):
            baseline = 'surface_flank' if any(arm=='surface_flank' for arm,_ in arms) else 'surface_cadence'
        elif any(arm in ('surface_cross','surface_restart') for arm,_ in arms):
            baseline = 'surface_cadence'
        elif any(arm=='surface_cadence' for arm,_ in arms):
            baseline = 'surface_stride' if any(arm=='surface_stride' for arm,_ in arms) else 'surface_flank'
        elif any(arm=='surface_stride' for arm,_ in arms):
            baseline = 'surface_flank' if any(arm=='surface_flank' for arm,_ in arms) else 'surface_windows'
    matched = {seed for arm,seed in scores if arm!=baseline and (baseline,seed) in scores}
    if seeds is not None and matched!=set(seeds):
        raise ValueError('Missing requested comparison pair')
    filename = 'pairs-corrections.json'
    if speed or velocity or deadline or memory or radial or recovery or clocks or transfer:
        models = {arm for arm,_ in arms} - {baseline}
        if len(models)!=1 or not matched or len(scores)!=2*len(matched):
            raise ValueError('Compared models require identical starts')
        name = models.pop()
        filename = 'pairs-speed.json' if name=='rapid' else f'pairs-{name}.json'
        if edge_check:
            filename = 'pairs-edge_check.json'
        if transfer:
            filename = f'pairs-transfer-{name}.json'
            if new_starts:
                if name not in ('hull_plan','hull_return','hull_windows'):
                    raise ValueError('Separate start manifest requires a supported planner')
                filename = ('pairs-transfer-hull_fresh.json' if name=='hull_plan'
                            else f'pairs-transfer-{name}_fresh.json')
        if radial and name=='radial_entry' and recordings(panels[0])[0]['task'].get('worker_hz')==120:
            filename = 'pairs-radial_fine.json'
    publish(out,arms,{k:v for k,v in scores.items() if k[1] in matched},len(matched),
            filename,comparison=True)


def publish(out,arms,scores,count,filename,comparison=False):
    scenes, tasks = {}, {}
    reference = out/'pairs-transfer-hull_fresh.json'
    if filename=='pairs-transfer-hull_outline.json':
        reference = out/'pairs-transfer-hull_refine.json'
    if filename=='pairs-transfer-hull_rolling.json':
        reference = out/'pairs-transfer-hull_outline.json'
    if filename=='pairs-transfer-hull_windows.json':
        reference = out/'pairs-transfer-hull_return_fresh.json'
    if filename=='pairs-transfer-surface_sync.json':
        reference = out/'pairs-transfer-surface_plan.json'
    if filename=='pairs-transfer-surface_clearance.json':
        reference = out/'pairs-transfer-surface_dense.json'
    if filename in ('pairs-transfer-surface_patient.json','pairs-transfer-surface_axes.json'):
        reference = out/'pairs-transfer-surface_clearance.json'
    reusable = ('pairs-transfer-hull_refine.json','pairs-transfer-hull_outline.json','pairs-transfer-hull_rolling.json',
                'pairs-transfer-hull_windows.json','pairs-transfer-surface_sync.json',
                'pairs-transfer-surface_clearance.json','pairs-transfer-surface_patient.json',
                'pairs-transfer-surface_axes.json')
    reuse = json.loads(reference.read_text()) if filename in reusable and reference.exists() else {}
    out.mkdir(parents=True, exist_ok=True)
    for arm, panel in arms:
        log = worker_log(panel)
        labels = events(log)[2]
        frames, contacts = clocks(log)
        for e in recordings(panel):
            seed = e['seed']
            score = scores.get((arm, seed))
            if not score or e['arm'] != arm:
                continue
            shape = score['shape']
            if tasks.setdefault(shape, e['task']) != e['task'] or arm in scenes.setdefault(shape, {}):
                raise ValueError('Unmatched or duplicate start')
            keys = e['ack'].tolist()
            times = np.array([frames[k][0] for k in keys])
            end = contacts.get(keys[-1])
            if (end is None) != (score['terminal']=='timeout') or e['terminal'] != score['terminal']:
                raise ValueError('Contact mismatch')
            duration = end-times[0] if end is not None else .05*len(keys)
            if end is not None and not np.isclose(duration, float(score['seconds'])):
                raise ValueError('Incorrect first touch')
            eyes = np.load(e['source'], mmap_mode='r')
            if len(keys) != int(score.get('ticks',len(keys))) or eyes.shape != (len(keys)+1,2,256,256):
                raise ValueError('Camera stream mismatch')
            stream = motion(np.stack([labels[k] for k in keys]), times)
            stream.update(seconds=round(duration,6), terminal=e['terminal'], angle=e.get('error_deg'))
            if filename.startswith('pairs-clock_'):
                stream.update(clock=e.get('clock_event'),tail=e['sent'][:,0].tolist())
            if filename in ('pairs-transfer-landing.json','pairs-transfer-corner.json','pairs-transfer-flight.json',
                            'pairs-transfer-hull_plan.json','pairs-transfer-hull_fresh.json','pairs-transfer-hull_refine.json',
                            'pairs-transfer-hull_outline.json','pairs-transfer-hull_rolling.json',
                            'pairs-transfer-hull_calibrated.json','pairs-transfer-hull_return.json',
                            'pairs-transfer-hull_return_fresh.json','pairs-transfer-hull_windows.json',
                            'pairs-transfer-hull_windows_fresh.json','pairs-transfer-hull_pose.json',
                            'pairs-transfer-hull_ranked.json','pairs-transfer-hull_update.json',
                            'pairs-transfer-hull_guarded.json','pairs-transfer-surface_plan.json',
                            'pairs-transfer-surface_sync.json','pairs-transfer-spike_margin.json',
                            'pairs-transfer-surface_quick.json','pairs-transfer-surface_turn.json',
                            *BLACKOUT_PAIRS):
                stream.update(tail=e['sent'][:,0].tolist())
            if filename in BLACKOUT_PAIRS:
                start,duration_ticks = e['task']['blackout']
                if start+duration_ticks!=e['task']['limit_ticks']:
                    raise ValueError('Expected blackout through first touch')
                check_blackout(eyes,np.asarray(e['visible']),start,len(keys)-start)
                stream.update(blackoutTick=start)
                # The verified zero frames in long timeouts need no image sheets.
                if e['terminal']=='timeout':
                    stream['blankTail'] = True
            if arm in ('surface_plan','surface_sync','spike_margin','surface_quick','surface_turn',
                       *BLIND_MODELS):
                trace = e.get('ring_plan',e.get('outer',[]))
                for i,row in enumerate(trace):
                    if 'hull_plan' in row:
                        stream['planTick'] = i
                        if 'sparse_rate' in row['hull_plan']:
                            stream['recoveredRate'] = row['hull_plan']['sparse_rate']
                        break
                if arm in ('surface_turn',*BLIND_MODELS):
                    for i,row in enumerate(trace):
                        if row.get('hull_revision',{}).get('delay_s'):
                            stream['turnTick'] = i
                            break
                if arm in FINISH_MODELS and 'planTick' in stream:
                    start = stream['planTick']
                    final = next((row['hull_revision'] for row in reversed(trace)
                                  if 'hull_revision' in row),trace[start]['hull_plan'])
                    if len(final['params'])==10 or 'refine_tick' in final or 'inverse_tick' in final:
                        delay = final['delay_s']
                        retry = arm=='surface_reconsider' and stream.get('turnTick')==start+5
                        lead = final.get('finish_s',.85 if retry else .55)
                        advance = final.get('advance_s',trace[start]['hull_plan'].get('advance_s',0.))
                        if 'route' in final:
                            routes = [trace[start]['hull_plan']['route']]
                            routes.extend(row['hull_revision']['route'] for row in trace if 'hull_revision' in row)
                            choice = 0 if final['route'] in ('slant','entry_short','entry_long') else min(len(routes)-1,18)
                            stream.update(route=final['route'],choiceTick=start+choice,
                                          routeChanges=[start+i for i in range(1,len(routes)) if routes[i]!=routes[i-1]])
                        if advance:
                            stream['advanceSeconds'] = advance
                            stream['flank'] = trace[start]['hull_plan'].get('flank',0.)
                        shift = final.get('phase_shift_s',0.)
                        if final.get('diagonal'):
                            stream.update(diagonal=True,phaseShift=shift)
                        if final.get('restart'):
                            stream.update(restartTick=start+5,cross=final['cross'],phaseShift=shift)
                        switch = start+round((trace[start]['phase_time']-advance+delay+shift-lead)/.05)
                        if stream.get('routeChanges'):
                            switch = max(switch,stream['routeChanges'][-1])
                        if 'refine_tick' in final:
                            switch = start+final['refine_tick']
                            stream.update(finishTick=switch,refined=True,
                                          correctionMm=1000*trace[start]['hull_plan']['range_correction_m'])
                            if 'inverse_tick' in final:
                                stream.update(choiceTick=start+final['inverse_tick'],inverse=True)
                        elif 'inverse_tick' in final:
                            stream.update(finishTick=start+final['inverse_tick'],inverse=True)
                        elif switch<len(keys):
                            # Revisions after the switch cannot change a command already sent.
                            active = trace[switch].get('hull_revision',final)
                            steering = np.clip(active['params'][6:],-1.,1.)
                            np.testing.assert_allclose(e['sent'][switch,1:].numpy(),steering,atol=1.e-6,rtol=0)
                            stream.update(finishTick=switch,turns=round(delay/e['task']['spin'][0]))
            if arm in ('hull_plan','hull_refine','hull_outline','hull_rolling','hull_calibrated',
                       'hull_fast2','hull_return','hull_windows','hull_history','hull_pose','hull_ranked',
                       'hull_update','hull_guarded'):
                i,plan = next((i,t['hull_plan']) for i,t in enumerate(e['outer']) if 'hull_plan' in t)
                stream['hull'] = dict(tick=i,angle=plan['angle'],time=plan['seconds'],ms=float(e['control_ms'][i]))
                if arm in ('hull_pose','hull_ranked','hull_update','hull_guarded'):
                    stream['hull']['checks'] = plan.get('checks',8)
                if arm in ('hull_update','hull_guarded'):
                    j, = [j for j,t in enumerate(e['outer']) if 'hull_update' in t]
                    stream['hull']['update'] = dict(tick=j,ms=float(e['control_ms'][j]),
                                                    **e['outer'][j]['hull_update'])
                if 'delay_s' in plan:
                    stream['hull']['delay'] = plan['delay_s']
                revisions = [r['hull_revision'] for r in e['outer'] if 'hull_revision' in r]
                if revisions:
                    stream['hull'].update(initial=plan['angle'],angle=revisions[-1]['angle'],
                                          time=revisions[-1]['seconds'],revisions=len(revisions))
                    if arm in ('hull_windows','hull_history'):
                        stream['hull'].update(initialDelay=plan['delay_s'],delay=revisions[-1]['delay_s'])
            if arm=='flight':
                stream['flight'] = [dict(tick=i,point=row['flight_point'],shift=row['flight_shift'])
                                    for i,row in enumerate(e['outer']) if 'flight_point' in row]
            if arm=='corner':
                for i,row in enumerate(e['outer']):
                    if 'corner_gap_m' in row:
                        stream['corner'] = dict(tick=i,gap=row['corner_gap_m'],advance=row['corner_advance_s'])
                        break
            if arm=='landing':
                for i,row in enumerate(e['outer']):
                    if 'landing_m' in row:
                        stream['landing'] = dict(tick=i,along=row['landing_m'],
                                                 shift=float(np.linalg.norm(row['landing_shift'])))
                        break
            if comparison:
                stream.update(period=float(score['period']),axis=score['axis'],
                              tilt=int(score['tilt_deg']) if score['tilt_deg'] else None)
            scenes[shape][arm] = stream
            reusable_arms = ('hull_plan','hull_refine','hull_outline','hull_return','surface_plan',
                             'surface_dense','surface_clearance')
            if arm in reusable_arms and reuse.get(shape,{}).get(arm)==stream and all(
                    (out/f'{shape}-{arm}-{j//32}.webp').is_file() for j in range(0,len(keys),32)):
                continue
            for start in range(0,len(keys),32):
                if stream.get('blankTail') and start>=stream['blackoutTick']:
                    break
                pair = eyes[start:min(start+32,len(keys))]
                sheet = Image.new('L',(2048,256*((len(pair)+3)//4)))
                for j,eye in enumerate(pair):
                    sheet.paste(Image.fromarray(np.hstack(eye)),(512*(j%4),256*(j//4)))
                sheet.save(out/f'{shape}-{arm}-{start//32}.webp',quality=85,method=3)
    if len(scenes)!=count or not scenes or any(len(s)!=2 for s in scenes.values()):
        raise ValueError('Incomplete pairs')
    (out/filename).write_text(json.dumps(scenes,allow_nan=False,separators=(',',':')))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('out','reference','student'):
        parser.add_argument(arg,type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--period',choices=['6.8','22.1'])
    mode.add_argument('--compare',type=Path,nargs='*')
    mode.add_argument('--speed',action='store_true')
    mode.add_argument('--speed-panels',type=Path,nargs='+')
    mode.add_argument('--detail-panels',type=Path,nargs='*')
    mode.add_argument('--velocity-panels',type=Path,nargs='*')
    mode.add_argument('--capacity-panels',type=Path,nargs='*')
    mode.add_argument('--deadline-panels',type=Path,nargs='*')
    mode.add_argument('--memory-panels',type=Path,nargs='*')
    mode.add_argument('--radial-panels',type=Path,nargs='*')
    mode.add_argument('--recovery-panels',type=Path,nargs='*')
    mode.add_argument('--clock-panels',type=Path,nargs='*')
    mode.add_argument('--transfer-panels',type=Path,nargs='*')
    parser.add_argument('--new-starts',action='store_true')
    parser.add_argument('--transfer-shapes',nargs='+',help='Restrict matched transfer panels to these meshes')
    parser.add_argument('--transfer-seeds',nargs='+',type=int,help='Export these matched live reruns')
    args = parser.parse_args()
    if args.transfer_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.transfer_panels],transfer=True,
                    new_starts=args.new_starts,shapes=args.transfer_shapes,seeds=args.transfer_seeds)
    elif args.clock_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.clock_panels],clocks=True)
    elif args.recovery_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.recovery_panels],recovery=True)
    elif args.radial_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.radial_panels],radial=True)
    elif args.memory_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.memory_panels],memory=True)
    elif args.deadline_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.deadline_panels],deadline=True)
    elif args.capacity_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.capacity_panels],capacity=True)
    elif args.velocity_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.velocity_panels],velocity=True)
    elif args.detail_panels is not None:
        comparisons(args.out,[args.reference,args.student,*args.detail_panels],detail=True)
    elif args.speed_panels:
        comparisons(args.out,[args.reference,args.student,*args.speed_panels],speed=True)
    elif args.speed:
        comparisons(args.out,[args.reference,args.student],speed=True)
    elif args.compare is not None:
        comparisons(args.out,[args.reference,args.student,*args.compare])
    else:
        export(args.out,args.reference,args.student,period=args.period)
