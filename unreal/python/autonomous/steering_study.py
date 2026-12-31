"""Compare steering parameterizations from a verified common pre-refinement state.

This is an offline sensitivity study. The measured track is reserved for scoring.
"""
import argparse
import time
from pathlib import Path
from unittest.mock import patch

import numpy as np

from . import hull_plan as hp
from .hull_windows import Native, STEP, reference, events, worker_log, recordings
from .interception import verify
from .outer_audit import write

MODES = ('polish','tight','tail','curve','turn','robust','fine')


def check_commands(old,new,start):
    """A steering-only change must preserve the prefix and all overlapping thrust."""
    n = min(len(old),len(new))
    if not 0<start<n or old.shape[1:]!=(5,) or new.shape[1:]!=(5,):
        raise ValueError('Invalid steering boundary or motor array')
    np.testing.assert_array_equal(old[:start],new[:start])
    np.testing.assert_array_equal(old[:n,0],new[:n,0])


def check_pair(before,after):
    """Verify the shared motor history and range model identity on a matched rerun."""
    from .range_model import RangeModel
    model = RangeModel()
    left = {e['seed']:e for e in recordings(before)}
    seen = set()
    for e in recordings(after):
        seed = e['seed']
        old = left[seed]
        if seed in seen or e['task']!=old['task'] or (old['arm'],e['arm'])!=('surface_peak','surface_polish'):
            raise ValueError('Invalid pair')
        if e.get('range_sha256')!=model.sha256 or seed%(61<<22) in model.families:
            raise ValueError('Unverified model or overlapping calibration family')
        trace = e['outer']
        start, = [i for i,r in enumerate(trace) if 'hull_plan' in r]
        revised = [(i,r['hull_revision']) for i,r in enumerate(trace)
                   if 'refine_tick' in r.get('hull_revision',{})]
        if not revised or len({r['refine_tick'] for _,r in revised})!=1:
            raise ValueError('Expected one steering boundary')
        boundary = start+revised[-1][1]['refine_tick']
        if revised[-1][0]>=boundary:
            raise ValueError('Steering plan changed after it was due')
        check_commands(old['sent'].numpy(),e['sent'].numpy(),boundary)
        seen.add(seed)
    if not seen:
        raise ValueError('Empty comparison')
    return len(seen)


def capture(panel):
    """Recover exact search inputs while checking every command against the recording."""
    states,_,labels,_ = events(worker_log(panel))
    swims = recordings(panel)
    if any(e['arm']!='surface_polish' or e['task']['lesson']!='cube' or
           'hull_plan' not in e['outer'][78] or
           not any('refine_tick' in r.get('hull_revision',{}) for r in e['outer']) for e in swims):
        raise ValueError('Expected refined cube trials starting at tick 78')
    it = iter(swims)
    original = hp.refine_route
    saved = []

    def record(search,state,track,backend):
        e = next(it)
        initial = list(map(np.copy,state))

        def tapped():
            for seq,info in search:
                yield seq,info
            times = np.arange(len(seq)*6)/120
            target,rot = reference(e,78,labels,states)(times)
            saved.append((e['seed'],initial,track,seq,info['seconds'],target,rot,e['error_deg']))
        yield from original(tapped(),state,track,backend)

    with patch.object(hp,'refine_route',record):
        verify(panel,'surface_polish',shapes=['cube'])
    if len(saved)!=len(swims):
        raise ValueError('Missing steering state')
    return saved


def alter(seq,mode,start,pop):
    """Change only the unsent controls at or after the steering boundary."""
    center,scale = (7,4) if mode=='turn' else (12,6)
    t = np.clip((np.arange(len(seq)-start)-center)/scale,-1,1)[None,:,None]
    width = 5 if mode=='tail' else 4
    delta = pop[:,None,:width]+t*pop[:,None,width:2*width]
    if mode=='curve':
        delta += (1-t**2)*pop[:,None,8:]
    cmds = np.broadcast_to(seq,(len(pop),*seq.shape)).copy()
    cmds[:,start:,-width:] += delta
    return cmds


def alternate(state,tr,seq,seconds,back,mode):
    R,v,w,m,P = state
    start = max(45,round((seconds-(1.10 if mode=='turn' else 1.85))*20))
    times = np.arange(len(seq)*6)*STEP
    target,cube = tr.predict(times)
    target[:,0] -= tr.range_correction
    cases = [(target,cube)]
    radius = {'tight':.0025,'robust':.005}.get(mode,.004)
    for off in np.ndindex(2,2,2):
        cases.append((target+(2*np.array(off)-1)*radius,cube))
    for turn in (-.012,.012):
        cases.append((target,hp.cube_rotation(tr.axis,tr.phase+times*tr.rate+turn)))
    rng = np.random.default_rng(56)
    scale = [.15,.05,.05,.15]
    if mode=='tail':
        scale.insert(0,.08)
    sigma = np.tile(scale,3 if mode=='curve' else 2)
    pop = np.zeros((96,len(sigma)))
    for it in range(24):
        if it:
            pop = pop[np.argsort(loss)[:8]][np.arange(len(pop))%8]
        noise = rng.normal(size=pop[8:].shape)*sigma
        pop[8:] += noise*np.exp(-it/7)*.23 if mode=='fine' else noise*np.exp(-it/8)
        cmds = alter(seq,mode,start,pop)
        path,pose = back.rollout(R,v,w,m,cmds,P)
        loss = np.zeros(len(pop))
        for j,(center,rotation) in enumerate(cases):
            _,angle,_ = back.contact(path,pose,center,rotation,edges=True)
            if not j:
                nominal = angle
            weight = 4 if j==0 and mode!='robust' else 1
            loss += weight*((angle>24.1)+.6*np.minimum(angle/30,3)**2)
    best = loss.argmin()
    return cmds[best].clip(-1.,1.),nominal[best]


def study(seed,state,tr,seq,seconds,target,rotation,live):
    back = Native(shape=2)
    row = dict(seed=seed,live=live)
    for mode in MODES:
        if mode=='polish':
            plans = hp.refine_route([(seq,dict(seconds=seconds,params=[]))],state,tr,back)
            cmd,info = list(plans)[-1]
            forecast = info['angle']
        else:
            cmd,forecast = alternate(state,tr,seq,seconds,back,mode)
        path,pose = back.rollout(*state[:4],cmd[None],state[4])
        tick,angle,_ = back.contact(path,pose,target,rotation,edges=True)
        row[mode] = float(angle[0]) if tick[0]>=0 else 180.
        row[mode+'_pred'] = float(forecast)
    return row


def benchmark(inputs,previous=None):
    """Time only steering updates, checking the entire command and forecast sequence."""
    class Counter(Native):
        calls = 0

        def resume(self,*args):
            self.calls += 1
            return super().resume(*args)

    full = Native(previous.resolve()) if previous else Native()
    full.can_resume = False
    cached = Counter()
    if not cached.can_resume:
        raise RuntimeError('Rebuild the hull kernel before benchmarking')

    for i,(seed,state,tr,seq,seconds,*_) in enumerate(sorted(inputs,key=lambda x:x[0])):
        cached.calls = 0
        expected = None
        timings = {full:[],cached:[]}
        for rep in range(2):
            for back in ((full,cached) if (i+rep)%2 else (cached,full)):
                search = hp.refine_route([(seq,dict(seconds=seconds,params=[]))],state,tr,back)
                next(search)
                updates = []
                start = time.perf_counter()
                for cmd,log in search:
                    timings[back].append((time.perf_counter()-start)*1000)
                    updates.append((cmd,log))
                    start = time.perf_counter()
                if expected is None:
                    expected = updates
                if not updates or len(expected)!=len(updates):
                    raise ValueError(f'Unexpected steering update count for {seed}')
                for (cmd,a),(other,b) in zip(expected,updates):
                    np.testing.assert_array_equal(cmd,other)
                    if a!=b:
                        raise ValueError(f'Steering forecast changed for {seed}')
        row = dict(seed=seed,duration_s=seconds,resume_calls=cached.calls,updates=len(expected))
        for back,label in ((full,'full'),(cached,'cached')):
            row[label+'_ms'] = round(sum(timings[back])/2,3)
            row[label+'_p95_ms'] = round(np.percentile(timings[back],95),3)
        yield row


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('panels',type=Path,nargs='+')
    parser.add_argument('--cache',action='store_true',help='Benchmark steering checkpoints')
    parser.add_argument('--previous-kernel',type=Path,help='Optional original DLL for the full simulation')
    args = parser.parse_args()
    if args.previous_kernel and not args.cache:
        parser.error('--previous-kernel requires --cache')
    inputs = (data for panel in args.panels for data in capture(panel))
    rows = list(benchmark(inputs,args.previous_kernel)) if args.cache else [study(*data) for data in inputs]
    if len({row['seed'] for row in rows})!=len(rows):
        raise ValueError('Repeated start')
    write(args.out,rows)
    if args.cache:
        print('Updates, full ms, cached ms',*(sum(r[k] for r in rows) for k in ('updates','full_ms','cached_ms')))
        raise SystemExit
    for mode in MODES:
        print(mode,sum(r[mode]<=180/7 for r in rows),len(rows))
