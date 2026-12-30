"""Isolated paired swims with a locked scenario and mask schedule."""
import argparse
from contextlib import contextmanager
import json
from pathlib import Path
import time
from .benchmark import fingerprint
from .live import run
from .outer_control import ARMS
from . import intercept_registry,hold_control,lead_control,phase_guard
from .interception import options as swim_options
from .outer_split import load,MOTION,MASKS
from .rotation_split import BASE
from .spin_trial import CLOCK,TURN,STUDENT,WORLD,LEAD,load_timing,VisualSteering,load_pursuit,Motion,Pace

PATHS=('spinTilt','varSpinH','varSpinV','varSpinD')


@contextmanager
def render_slot(folder):
    """Serialize heavyweight Unreal panels on a shared Windows GPU."""
    import msvcrt
    import mmap
    from bridge import SIZE
    with (folder/'.outer-render.lock').open('a+b') as f:
        if not f.tell():
            f.write(b'0')
            f.flush()
        f.seek(0)
        while True:
            try:
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
                break
            except PermissionError:
                time.sleep(2.)
        try:
            # A previously started run may predate this file lock.
            for slot in (7,8):
                with mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}") as region:
                    busy=region[:4]==b'COL1'
                until=time.monotonic()+900
                while busy and time.monotonic()<until:
                    time.sleep(4.)
                    with mmap.mmap(-1,SIZE,tagname=rf"Local\ColonySchoolV2_{slot}") as region:
                        busy=region[:4]==b'COL1'
            yield
        finally:
            f.seek(0)
            msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)


def policy_sources(arms=()):
    names=('outer_control','outer_memory','slow_bounds','slow_control','slow_memory',
           'slow_pursuit','pursuit','paint','runtime','general_control','adaptation')
    names+=intercept_registry.sources(arms)
    if set(arms).intersection(phase_guard.EXTRA):
        names+=('phase_guard',)
    if set(arms).intersection(lead_control.EXTRA+phase_guard.EXTRA):
        names+=('lead_control',)
    if set(arms).intersection(hold_control.EXTRA+lead_control.EXTRA+phase_guard.EXTRA):
        names+=('hold_control',*intercept_registry.sources(('anchor',)))
    return {name:fingerprint(Path(__file__).with_name(name+'.py')) for name in names}


def checkpoint(arm,expanded):
    if arm=='expanded':
        return Path(expanded)
    return BASE if arm=='baseline' else MOTION


def select(spec,panel,group,paths,limit,masks,channel='paint'):
    tasks=[]
    families={}
    assigned={}
    for task in spec['panels'][panel]:
        index=assigned.setdefault(task['seed'],len(assigned))
        if group!='all' and task['group']!=group:
            continue
        band=task['band']
        seen=families.setdefault(band,{})
        i=seen.setdefault(task['seed'],len(seen))
        if limit and i>=limit:
            continue
        if paths=='moving' and task['mode']==PATHS[0]:
            continue
        if paths=='balanced' and task['mode']!=PATHS[1+(i+band)%3]:
            continue
        if paths=='rotating' and task['mode']!=PATHS[(i+i//4)%4]:
            continue
        if paths=='assigned' and task['mode']!=PATHS[(index+index//4)%4]:
            continue
        if paths=='fixed' and task['mode']!=PATHS[0]:
            continue
        for mask in masks:
            condition=dict(task,mask_s=mask)
            if channel!='paint':
                condition['mask_channel']=channel
            tasks.append(condition)
    if not tasks or len({(t['seed'],t['mode'],t['mask_s']) for t in tasks})!=len(tasks):
        raise ValueError('Choose nonempty, unique conditions')
    return tasks


def trial(manifest,digest,out,panel,group,paths,limit,masks,arms,expanded=None,channel='paint',slot=8):
    secondary=panel=='regression' and arms==['baseline']
    if not secondary and (not {'reference','adaptive'}.intersection(arms) or len(set(arms))!=len(arms)):
        raise ValueError('Include a frozen comparator and unique arms')
    if 'expanded' in arms:
        if panel!='stress' or expanded is None:
            raise ValueError('Provide expanded weights for stress comparisons only')
        exposure=json.loads(expanded.read_text()).get('expanded',{})
        if exposure.get('parent')!=fingerprint(MOTION) or exposure.get('training_seconds')!=[1.5,12.5]:
            raise ValueError('Unknown expanded model or exposure range')
    spec=load(manifest,digest)
    tasks=select(spec,panel,group,paths,limit,masks,channel)
    visual=VisualSteering(TURN,STUDENT)
    clock=load_timing(CLOCK,visual)
    lead=load_pursuit(LEAD,visual)
    checkpoints={arm:checkpoint(arm,expanded) for arm in arms}
    hashes={k:fingerprint(v) for k,v in checkpoints.items()}
    sources=policy_sources(arms)

    def factory(name):
        def options(*_):
            settings=swim_options(visual,clock,lead,name,checkpoints[name])
            if settings['timing'].correction.sha256!=hashes[name]:
                raise ValueError('Changed controller weights')
            return settings
        return STUDENT,options

    with render_slot(MOTION.parent.parent):
        run(WORLD,out,tasks,{arm:factory(arm) for arm in arms},slot=slot)
    if sources!=policy_sources(arms):
        raise ValueError('Controller changed during trial')
    design=dict(manifest=digest,panel=panel,group=group,paths=paths,arms=hashes,
                masks=masks,limit=limit,channel=channel,sources=sources,
                expanded=str(expanded.resolve()) if expanded else None)
    (out/'outer.json').write_text(json.dumps(design,indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest',type=Path)
    p.add_argument('digest')
    p.add_argument('out',type=Path)
    p.add_argument('--panel',choices=['dev','confirm','stress','regression','early','boundary','endurance','mixed'],required=True)
    p.add_argument('--group',choices=['fast','slow','all'],default='all')
    p.add_argument('--paths',choices=['balanced','fixed','moving','all','rotating','assigned'],default='all')
    p.add_argument('--limit',type=int,default=0)
    p.add_argument('--masks',type=int,choices=[0,*MASKS],nargs='+',default=[0])
    p.add_argument('--arms',choices=(*ARMS,*intercept_registry.EXPERIMENTS,*hold_control.EXTRA,*lead_control.EXTRA,*phase_guard.EXTRA),nargs='+',default=['reference','adaptive'])
    p.add_argument('--expanded',type=Path)
    p.add_argument('--channel',choices=['paint','outline','image'],default='paint')
    p.add_argument('--slot',type=int,choices=[7,8,9],default=8)
    trial(**vars(p.parse_args()))
