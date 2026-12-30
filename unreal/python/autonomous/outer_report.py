"""Score locked extrapolation swims. Keep each family's mask and path pairs together."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from propulsion_report import events
from .benchmark import fingerprint,timings
from .policy import DT
from .general_report import compare
from .spin_trial import CLOCK,TURN,STUDENT,WORLD,LEAD
from .spin_report import measure,mean
from .intercept_diagnostics import diagnose
from .outer_audit import audit,write,clocks,worker_log
from .outer_split import load
from .outer_trial import select,checkpoint,policy_sources
from .replay import recordings,replay


def summarize(rows):
    result={}
    for arm in sorted({r['arm'] for r in rows}):
        block=[r for r in rows if r['arm']==arm]
        row=dict(n=len(block),hits=sum(r['hit'] for r in block),timeouts=sum(r['timeout'] for r in block),
                 overrides=sum(r['overrides'] for r in block),never=sum(r['usable']==0 for r in block),
                 masked=sum(r['masked_ticks']>0 for r in block))
        row.update(never_hits=sum(r['hit'] for r in block if not r['usable']),
                   full_mask=sum(r['mask']>0 and r['masked_ticks']>=round(r['mask']/DT) for r in block),
                   early=sum((r['window_error_ms'] or 0)>0 for r in block if not r['hit']),
                   late=sum((r['window_error_ms'] or 0)<0 for r in block if not r['hit']),
                   unreachable=sum(r['unreachable'] for r in block))
        for field in ('contact_deg','mae_1.0s','bias_ms','turn_fraction','age_s','window_error_ms'):
            row[field]=mean([r[field] for r in block])
        base='adaptive' if any(r['arm']=='adaptive' for r in rows) and not any(r['arm']=='reference' for r in rows) else 'reference'
        if arm!=base and not (arm=='baseline' and len(block)==len(rows)):
            # Include mask assignment in the pair identifier even if the
            # fish never saw enough paint to trigger the assigned mask.
            paired=compare([dict(r,period=(r['period'],r['mask'])) for r in rows],arm,base)
            row['comparator']=base
            row['paired']=paired
        result[arm]=row
    return result


def replay_arm(args):
    root,arm,path=args
    replay(WORLD,STUDENT,root,steering=TURN,timing=CLOCK,pursuit=LEAD,spin_arm=arm,adapter=path)
    return json.loads((root/(arm+'_replay.json')).read_text())


def report(root,manifest,check=False,jobs=1):
    design=json.loads((root/'outer.json').read_text())
    spec=load(manifest,design['manifest'])
    tasks=select(spec,design['panel'],design['group'],design['paths'],design['limit'],design['masks'],design.get('channel','paint'))
    episodes=recordings(root)
    arms=list(design['arms'])
    assert len(episodes)==len(tasks)*len(arms)==len({e['source'] for e in episodes})
    for i,t in enumerate(tasks):
        block=episodes[i*len(arms):(i+1)*len(arms)]
        assert [e['arm'] for e in block]==arms[::1 if i%2==0 else -1]
        assert all(e['task']==t for e in block)
    text=worker_log(root)
    state,touches,labels,_=events(text)
    frames,contacts=clocks(text)
    groups=defaultdict(list)
    rows=[]
    for e in episodes:
        t=e['task']
        assert e['adaptation']['adapter']==design['arms'][e['arm']]
        r=measure(e,state)
        contact,_=diagnose(e,state,touches,labels)
        early=contact.get('early_s')
        trace=e['outer']
        choices=[i*DT+z['selected_s'] for i,z in enumerate(trace) if z.get('selected_s') is not None]
        positions=np.stack([labels[k] for k in e['ack'].tolist()])
        distance=np.linalg.norm(positions[:,3:]-positions[:,:3],axis=1)
        r.update(switches=sum(abs(b-a)>3 for a,b in zip(choices,choices[1:])),
                 closest_cm=float(min(distance)),receding=int(r['timeout'] and distance[-1]>min(distance)+10),
                 outline_gap_s=(len(trace)-1-max((i for i,z in enumerate(trace) if z['outline']),default=-1))*DT,
                 mask_duration_s=sum(z['masked'] for z in trace)*DT,
                 mask_channel=t.get('mask_channel','paint'))
        last=int(e['ack'][-1])
        bias=None
        if last in contacts and len(trace)>10:
            key=int(e['ack'][-11])
            bias=1000*(contacts[last]-frames[key][0]-trace[-11]['eta'])
        r.update(mode=t['mode'],mask=t['mask_s'],masked_ticks=sum(z['masked'] for z in trace),
                 unreachable=int(not contact.get('reachable_normal',True)),
                 age_s=contact['final_gap_s'],window_error_ms=None if early is None else float(early*1000),
                 turn_fraction=None if early is None else float(abs(early)/t['spin'][0]),bias_ms=float(bias) if bias is not None else None)
        rows.append(r)
        for key in ['all',t['group'],t['lesson'],t['group']+'/'+t['lesson'],t['group']+'/'+t['mode'],
                    'band/'+str(t['band']),'mask/'+str(t['mask_s']),'period/'+r['period']]:
            groups[key].append(r)
        if t['mask_s']>=8:
            groups['long_mask'].append(r)
    stats={k:summarize(v) for k,v in groups.items()}
    control={a:timings(np.concatenate([e['control_ms'].numpy() for e in episodes if e['arm']==a])) for a in arms}
    result=dict(design=design,stats=stats,control=control,replayed=False,rows=rows)
    write(root/'swims.csv',rows)
    dest=root/'scores.json'
    dest.write_text(json.dumps(result,indent=2,allow_nan=False))
    for group in ('all','fast/moving','slow/moving','long_mask'):
        if group in stats:
            print(group,{a:(r['hits'],r['n'],r['timeouts']) for a,r in stats[group].items()},flush=True)
    if not (root/'audit'/'audit.json').exists():
        audit(root,root/'audit')
    if check:
        if 'sources' in design and design['sources']!=policy_sources(arms):
            raise ValueError('Replay requires original controller sources')
        work=[]
        for a in arms:
            path=checkpoint(a,design['expanded'])
            if fingerprint(path)!=design['arms'][a]:
                raise ValueError('Weights changed')
            work.append((root,a,path))
        with ProcessPoolExecutor(max_workers=jobs) as pool:
            for a,results in zip(arms,pool.map(replay_arm,work),strict=True):
                expected=[e for e in episodes if e['arm']==a]
                for rec,e in zip(results,expected,strict=True):
                    assert rec['seed']==e['seed'] and rec['timings']['ticks']==len(e['ack']) and rec['changed']==0
        result['replayed']=True
        dest.write_text(json.dumps(result,indent=2,allow_nan=False))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('root',type=Path)
    p.add_argument('manifest',type=Path)
    p.add_argument('--check',action='store_true')
    p.add_argument('--jobs',type=int,default=1)
    report(**vars(p.parse_args()))
