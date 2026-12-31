"""Compare validated, matched surface swims and audit planning latency."""
import argparse
import csv
from pathlib import Path

import numpy as np

from .edge_calibration import Calibration
from .outer_audit import write
from .replay import recordings

PREFIX = {'surface_sync':'','spike_margin':'spike_','surface_quick':'quick_','surface_turn':'turn_',
          'surface_memory':'memory_','surface_fit':'fit_','surface_dense':'dense_',
          'surface_clearance':'clearance_','surface_patient':'patient_','surface_axes':'axes_',
          'surface_sparse':'sparse_','surface_rapid':'rapid_','surface_finish':'finish_',
          'surface_reconsider':'reconsider_','surface_windows':'windows_','surface_pairs':'pairs_',
          'surface_early':'early_','surface_flank':'flank_','surface_stride':'stride_',
          'surface_cadence':'cadence_','surface_restart':'restart_','surface_cross':'cross_',
          'surface_diagonal':'diagonal_','surface_duel':'duel_','surface_peak':'peak_','surface_range':'range_',
          'surface_polish':'polish_','surface_burst':'burst_','surface_slant':'slant_','surface_entry':'entry_','surface_inverse':'inverse_'}
RECOVERY_MODELS = ('surface_restart','surface_cross','surface_diagonal','surface_duel','surface_peak',
                   'surface_range','surface_polish','surface_burst','surface_slant','surface_entry','surface_inverse')
FLANK_MODELS = ('surface_flank','surface_stride','surface_cadence',*RECOVERY_MODELS)
EARLY_MODELS = ('surface_early',*FLANK_MODELS)
WINDOW_MODELS = ('surface_windows','surface_pairs',*EARLY_MODELS)
FINISH_MODELS = ('surface_finish','surface_reconsider',*WINDOW_MODELS)
SPARSE_MODELS = ('surface_sparse','surface_rapid',*FINISH_MODELS)
BLIND_MODELS = ('surface_fit','surface_dense','surface_clearance','surface_patient','surface_axes',*SPARSE_MODELS)


def approach_speeds(positions,ack):
    """Average over 100 ms ending at the final pre-contact exposure."""
    a,b = positions[int(ack[-4])],positions[int(ack[-2])]
    fish,target = ((b-a)/10.).reshape(2,3)  # cm per 0.1 s to m/s
    radial = (np.linalg.norm(a[3:]-a[:3])-np.linalg.norm(b[3:]-b[:3]))/10.
    return dict(fish_mps=round(float(np.linalg.norm(fish)),4),
                relative_mps=round(float(np.linalg.norm(fish-target)),4),
                closing_mps=round(float(radial),4))


def check_blackout(eyes,visible,start,duration):
    """Verify actual stereo inputs independently of the requested mask."""
    stop = start+duration
    if start<0 or duration<=0 or stop>len(visible) or len(eyes)!=len(visible)+1:
        raise ValueError('Incomplete blackout')
    hidden = np.zeros(len(visible),dtype=bool)
    hidden[start:stop] = True
    if np.any(eyes[start:stop]) or not np.array_equal(visible,~hidden):
        raise ValueError('Incorrect blackout frames')
    for i in (start-1,stop):
        if 0<=i<len(visible) and not all(np.any(eye) for eye in eyes[i]):
            raise ValueError('Missing stereo frame beside blackout')


def collect(panels,shapes=None):
    cal = Calibration()
    blind = None
    range_model = None
    tasks,rows = {},{}
    for panel in panels:
        truth = None
        with (panel/'shapes.csv').open() as f:
            scores = {int(row['seed']):row for row in csv.DictReader(f)}
        for e in recordings(panel):
            seed,arm = e['seed'],e['arm']
            score = scores.pop(seed)
            if shapes and e['task']['lesson'] not in shapes:
                continue
            if seed%(61<<22) in cal.families:
                raise ValueError('Calibration family in evaluation')
            if e['task']!=tasks.setdefault(seed,e['task']) or e['task'].get('worker_hz')!=120:
                raise ValueError('Mismatched tasks or physics rate')
            if e['terminal']!=score['terminal'] or int(score['hit'])!=int(e['terminal']=='paint'):
                raise ValueError('Score disagrees with recording')
            if arm!='glimpse' and e.get('edge_sha256')!=cal.sha256:
                raise ValueError('Mismatched stereo weights')
            if arm in BLIND_MODELS:
                from .surface_calibration import SurfaceCalibration
                if blind is None:
                    blind = SurfaceCalibration()
                if e.get('blind_sha256')!=blind.sha256 or seed%(61<<22) in blind.families:
                    raise ValueError('Invalid blind weights or overlapping calibration family')
            row = rows.setdefault(seed,{k:score[k] for k in
                ('seed','shape','axis','period','spin_sign','initial_phase_deg','tilt_deg')})
            if arm+'_hit' in row:
                raise ValueError('Repeated arm and seed')
            for k in ('hit','angle_deg','seconds'):
                row[arm+'_'+k] = score[k]
            start,duration = e['task']['blackout']
            if duration:
                # The last image is post-contact. Verify every exposure used
                # for a command, including the one just before first contact.
                actual = duration
                if start+duration==e['task']['limit_ticks']:
                    actual = len(e['sent'])-start
                    row[arm+'_blind_ticks'] = actual
                check_blackout(np.load(e['source'],mmap_mode='r'),np.asarray(e['visible']),start,actual)
                row.update(blackout_start_tick=start,blackout_ticks=duration)
            if arm in PREFIX:
                trace = e.get('ring_plan',e.get('outer',[]))
                times = np.asarray(e['control_ms'])
                plan = [i for i,r in enumerate(trace) if 'hull_plan' in r]
                if len(plan)>1:
                    raise ValueError('Multiple initial plans')
                stats = dict(plan_tick=plan[0] if plan else None,
                           plan_ms=round(float(times[plan[0]]),3) if plan else None,
                           p95_ms=round(float(np.percentile(times,95)),3),
                           max_ms=round(float(times.max()),3),over_85=int((times>85).sum()),
                           decisions=len(times))
                prefix = PREFIX[arm]
                if arm in ('surface_memory',*BLIND_MODELS):
                    stats['blind_s'] = trace[plan[0]]['hull_plan'].get('blind_s') if plan else None
                    if arm in SPARSE_MODELS:
                        stats['recovered_rate'] = trace[plan[0]]['hull_plan'].get('sparse_rate') if plan else None
                    if arm in EARLY_MODELS:
                        stats['advance_s'] = trace[plan[0]]['hull_plan'].get('advance_s',0.) if plan else None
                    if arm in FLANK_MODELS:
                        stats['offset_sign'] = trace[plan[0]]['hull_plan'].get('flank',0.) if plan else None
                    if arm in ('surface_cadence',*RECOVERY_MODELS):
                        revisions = [r['hull_revision'] for r in trace if 'hull_revision' in r]
                        stats['used_diagonal'] = int(bool(plan and trace[plan[0]]['hull_plan'].get('diagonal')))
                        stats['fifth_cost'] = revisions[3]['cost'] if len(revisions)>=4 else None
                        stats['restarted'] = int(any(r.get('restart') for r in revisions))
                        stats['phase_shift_s'] = revisions[-1].get('phase_shift_s',0.) if revisions else None
                        if arm in ('surface_peak','surface_range','surface_polish','surface_burst','surface_slant','surface_entry','surface_inverse'):
                            if arm in ('surface_range','surface_polish','surface_burst','surface_slant','surface_entry','surface_inverse'):
                                from .range_model import RangeModel
                                if range_model is None:
                                    range_model = RangeModel()
                                if 'range_sha256' in e and e['range_sha256']!=range_model.sha256:
                                    raise ValueError('Changed range calibration')
                                if seed%(61<<22) in range_model.families:
                                    raise ValueError('Range calibration family in evaluation')
                            history = ([trace[plan[0]]['hull_plan']]+revisions) if plan else []
                            routes = [p['route'] for p in history if 'route' in p]
                            stats['route'] = routes[-1] if routes else None
                            stats['switches'] = sum(a!=b for a,b in zip(routes,routes[1:]))
                            stats['final_advance_s'] = history[-1]['advance_s'] if routes else None
                            stats['forecast_deg'] = history[-1]['angle'] if routes else None
                            if arm in ('surface_polish','surface_burst','surface_slant','surface_entry','surface_inverse') and routes:
                                start = history[-1].get('refine_tick',history[-1].get('inverse_tick'))
                                stats['steer_tick'] = plan[0]+start if start is not None else None
                                stats['correction_mm'] = 1000*history[0].get('range_correction_m',0.)
                    if arm in FINISH_MODELS:
                        stats['delay_s'] = max((r.get('hull_revision',{}).get('delay_s',0.) for r in trace),default=0.)
                        if arm in WINDOW_MODELS:
                            stats['final_delay_s'] = next((r['hull_revision']['delay_s'] for r in reversed(trace)
                                                          if 'delay_s' in r.get('hull_revision',{})),0.)
                    stats.update(range_error_mm=None,paint_error_deg=None)
                    stats.update(fish_mps=None,relative_mps=None,closing_mps=None)
                    if plan:
                        # Read simulator labels only after the recorded swim has ended.
                        from .hull_audit import events,worker_log
                        from .hull_rollout import cube_rotation
                        if truth is None:
                            truth = events(worker_log(panel))
                        states,_,positions,_ = truth
                        i = plan[0]
                        fit = trace[i]['hull_plan']
                        xyz = positions[int(e['ack'][i])]
                        if e['terminal'] in ('paint','miss') and len(e['ack'])>=4:
                            stats.update(approach_speeds(positions,e['ack']))
                        stats['range_error_mm'] = round(1000*fit['depth_m']-10*(xyz[3]-xyz[0]),3)
                        if score['shape']!='torus':
                            elapsed = .05*(len(e['sent'])-1-i)
                            phase = fit['phase']+fit['rate']*elapsed
                            mark = -cube_rotation(fit['axis'],np.array([phase]))[0,:,0]
                            label = states[int(e['ack'][-1])][:3]
                            error = np.arccos(np.clip(mark@label/np.linalg.norm(label),-1.,1.))
                            stats['paint_error_deg'] = round(float(np.degrees(error)),3)
                row.update({prefix+k:v for k,v in stats.items()})
        if scores:
            raise ValueError('Missing recordings')
    return list(rows.values())


def report(rows,arms):
    for arm in arms:
        hits = [row for row in rows if int(row[arm+'_hit'])]
        print(arm,len(hits),'/',len(rows),'median successful seconds',
              round(float(np.median([float(row[arm+'_seconds']) for row in hits])),3) if hits else None)
    for name,prefix in PREFIX.items():
        if name not in arms:
            continue
        print(name,'plans',sum(r[prefix+'plan_tick'] is not None for r in rows),
              'over 85 ms',sum(r[prefix+'over_85'] for r in rows),'/',sum(r[prefix+'decisions'] for r in rows),
              'worst swim p95',max(r[prefix+'p95_ms'] for r in rows),'peak',max(r[prefix+'max_ms'] for r in rows))
    for a,b in [('glimpse','surface_sync'),('surface_sync','spike_margin'),('spike_margin','surface_quick'),
                ('surface_quick','surface_turn'),('surface_turn','surface_memory'),('surface_turn','surface_fit'),
                ('surface_fit','surface_dense'),('surface_turn','surface_dense'),
                ('surface_dense','surface_clearance'),('surface_clearance','surface_patient'),
                ('surface_clearance','surface_axes'),('surface_axes','surface_sparse'),
                ('surface_sparse','surface_rapid'),('surface_rapid','surface_finish'),
                ('surface_finish','surface_reconsider'),('surface_reconsider','surface_windows'),
                ('surface_windows','surface_pairs'),('surface_pairs','surface_early'),
                ('surface_early','surface_flank'),('surface_pairs','surface_flank'),
                ('surface_windows','surface_stride'),('surface_flank','surface_stride'),
                ('surface_windows','surface_cadence'),('surface_flank','surface_cadence'),
                ('surface_stride','surface_cadence'),('surface_cadence','surface_restart'),
                ('surface_cadence','surface_cross'),('surface_flank','surface_diagonal'),
                ('surface_cadence','surface_diagonal'),('surface_cadence','surface_duel'),
                ('surface_diagonal','surface_peak'),('surface_peak','surface_range'),
                ('surface_peak','surface_polish'),('surface_polish','surface_burst'),
                ('surface_burst','surface_slant'),('surface_slant','surface_entry'),('surface_entry','surface_inverse')]:
        if a not in arms or b not in arms:
            continue
        delta = [float(r[b+'_seconds'])-float(r[a+'_seconds']) for r in rows
                 if int(r[b+'_hit']) and int(r[a+'_hit'])]
        if delta:
            print(a,b,'paired hits',len(delta),'median time change',round(float(np.median(delta)),4))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--shapes',nargs='+')
    parser.add_argument('--only-seeds',type=int,nargs='+',help='Score an explicit matched rerun subset')
    parser.add_argument('--exclude-seed',type=int,action='append',default=[],
                        help='Exclude an explicitly identified invalid start for all arms')
    args = parser.parse_args()
    rows = collect(args.panels,args.shapes)
    if args.only_seeds:
        rows = [r for r in rows if int(r['seed']) in args.only_seeds]
        if sorted(int(r['seed']) for r in rows)!=sorted(args.only_seeds):
            raise ValueError('Every requested seed must occur once')
    for seed in args.exclude_seed:
        if not any(int(row['seed'])==seed for row in rows):
            raise ValueError('Excluded seed not in panel')
        rows = [row for row in rows if int(row['seed'])!=seed]
    arms = sorted({key[:-4] for row in rows for key in row if key.endswith('_hit')})
    if not arms or any(arm+'_hit' not in row for row in rows for arm in arms):
        raise ValueError('Expected identical starts for each controller')
    for period in sorted({row['period'] for row in rows}):
        print(period)
        report([row for row in rows if row['period']==period],arms)
    print('Overall')
    report(rows,arms)
    write(args.out,rows)
