"""Pair guided or neural clock interventions with the original live swims."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
import torch

from propulsion_report import events
from .outer_audit import clocks,worker_log,write
from .replay import recordings
from .rotation_prior import degrees


BASES = {'clock_guided':'glimpse','clock_early':'glimpse','clock_turn':'glimpse',
         'clock_actor':'memory_recovery','clock_motor':'glimpse','clock_limited':'glimpse','clock_risk':'glimpse'}


def trigger_windows(root,files):
    """Audit tail headroom on identical trajectories at different forecast ticks."""
    results = {}
    for path in files:
        with path.open() as f:
            rows = list(csv.DictReader(f))
        index = {(row['panel'],int(row['seed'])):row for row in rows}
        if len(rows)!=len(index) or (results and results.keys()!=index.keys()):
            raise ValueError('Expected matching unique recordings')
        for key,row in index.items():
            results.setdefault(key,[]).append(row)
    for name in sorted({k[0] for k in results}):
        with torch.serialization.safe_globals([np._core.multiarray.scalar,np.dtype,
                np.dtypes.Float64DType,np.dtypes.Float32DType,np.dtypes.Int64DType]):
            swims = recordings(root/name)
        for e in swims:
            key = name,e['seed']
            if key not in results:
                continue
            for path,r in zip(files,results.pop(key),strict=True):
                if e['task']['lesson']!=r['shape'] or e['task']['spin'][0]!=float(r['period']):
                    raise ValueError('Incorrect forecast source')
                data = dict(clock=path.stem,**r)
                if r['tick']:
                    tick = int(r['tick'])
                    tail = e['sent'][tick:tick+9,0]
                    if tick<0 or len(tail)==0:
                        raise ValueError('Invalid forecast tick')
                    data.update(tail_ticks=len(tail),full=int((tail>=.999).sum()),
                                mean_tail=float(tail.mean()))
                yield data
    if results:
        raise ValueError('Missing forecast sources')


def compare(before,after):
    if before['task']!=after['task'] or before['arm']!=BASES[after['arm']]:
        raise ValueError('Different starts or wrong base controller')
    event = after['clock_event']
    adjusted = bool(event and any(event.get('delta',())))
    stop = event['tick'] if adjusted else len(after['ack'])
    if not adjusted:
        if len(before['ack'])!=stop or before['terminal']!=after['terminal']:
            raise ValueError('Different outcomes without intervention')
    for key in ('sent','applied'):
        torch.testing.assert_close(before[key][:stop],after[key][:stop],rtol=0,atol=0)
    if not event:
        return dict(triggered=0,intervention=0)
    i = event['tick']
    end = min(i+9,len(before['ack']),len(after['ack']))
    if end<=i:
        raise ValueError('Trigger after terminal frame')
    tail = before['sent'][i:end,0]
    tail_after = after['sent'][i:end,0]
    return dict(triggered=1,tick=i,clock_s=event['eta'],ready=int(event['ready']),
                intervention=int(adjusted),requested_delta_m_s=event.get('delta',[0.]*3)[2],
                tail_ticks=len(tail),base_full=int((tail>=.999).sum()),
                mean_abs_tail_change=float((tail-tail_after).abs().mean()))


def response_change(a,b,event):
    """Compare integrated gyro and estimated forward travel on paired swims."""
    from .motor_response import STEPS
    from .policy import DT
    i = event['tick']
    def motion(e):
        if i+STEPS>=len(e['ack']):
            raise ValueError('Incomplete motor response window')
        sl = slice(i+1,i+STEPS+1)
        gyro = e['sensors'][sl,5:8]
        return DT*torch.stack((-gyro[:,1],gyro[:,2],e['timing'][sl,4])).sum(1)
    measured = motion(b)-motion(a)
    return {prefix+key:float(value)
            for prefix,values in [('predicted_',event['response']),('observed_',measured)]
            for key,value in zip(('pitch_rad','yaw_rad','travel_m'),values,strict=True)}


def audit(base,panel):
    with (base/'shapes.csv').open() as f:
        old = list(csv.DictReader(f))
    with (panel/'shapes.csv').open() as f:
        new = list(csv.DictReader(f))
    log = worker_log(panel)
    frames,times = clocks(log)
    contacts = events(log)[1]
    measurements = json.loads((panel/'report.json').read_text())['swims']
    for a,b,s,t,report in zip(recordings(base),recordings(panel),old,new,measurements,strict=True):
        for e,r in ((a,s),(b,t)):
            if e['seed']!=int(r['seed']) or e['terminal']!=r['terminal']:
                raise ValueError('Mismatched score')
        if b['seed']!=report['task']['seed']:
            raise ValueError('Mismatched controller measurements')
        row = dict(base=a['arm'],arm=b['arm'],base_outcome=s['terminal'],
                   control_p95_ms=report['control']['p95_ms'],
                   over_budget=report['control']['over_budget'],
                   base_angle_deg=s['angle_deg'],base_s=s['seconds'],**t,**compare(a,b))
        if 'worker_hz' in b['task']:
            row['worker_hz'] = b['task']['worker_hz']
        event = b['clock_event']
        if event and 'response' in event:
            row.update(response_change(a,b,event))
        if event and 'choice' in event:
            from .contact_risk import NAMES
            row['choice'] = event['choice']
            for key in ('hit_probability','early_probability'):
                row.update({key+'_'+arm:p for arm,p in zip(NAMES,event[key],strict=True)})
        if event:
            row['trigger_control_ms'] = float(b['control_ms'][event['tick']])
        if event and b['terminal'] in ('paint','miss'):
            k = int(b['ack'][-1])
            elapsed = times[k]-frames[int(b['ack'][event['tick']])][0]
            row.update(actual_remaining_s=elapsed,time_error_s=event['eta']-elapsed)
            if event['ready']:
                mark = torch.tensor(contacts[k][-3:],dtype=torch.float32)
                row['forecast_error_deg'] = float(degrees(torch.tensor(event['mark']),mark))
        yield row


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--pair',nargs=2,type=Path,action='append')
    mode.add_argument('--windows',nargs='+',type=Path,metavar='PATH',
                      help='Recording root followed by forecast CSV files')
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    if args.windows:
        if len(args.windows)<3:
            parser.error('Provide recording root and two or more clocks')
        write(args.out,list(trigger_windows(args.windows[0],args.windows[1:])))
        raise SystemExit(0)
    rows = [r for pair in args.pair for r in audit(*pair)]
    if len({(r['seed'],r['arm']) for r in rows})!=len(rows):
        raise ValueError('Duplicate swims')
    write(args.out,rows)
