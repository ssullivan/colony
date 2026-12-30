"""Publishable stereo excerpts from the verified mixed guard comparison."""
import csv
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image
from .outer_audit import worker_log, events
from .replay import recordings
from .arc_bank import PlaneTrack
from .outer_memory import AngularTrack, normal_at
from .benchmark import ROOT

SCENES={230875789:'diagonal',1347174751:'horizontal',1088274730:'fixed',1172226507:'vertical'}
FINAL={1391747137:'slow',1432953210:'quick',1317331049:'miss',743654198:'return'}


def export(out,final=False):
    p=ROOT/'Local'/('mixed-intercept-1' if final else 'mixed-guard-1')
    selected=FINAL if final else SCENES
    digest=('c9896e08ea369ff33852fcc3b4dfc41e1a5a20ee7bf4509d8611c380cab8afe7' if final
            else '42b05ea2f0925632048aa6303f164568deeb4097749e9b59b614106fac619da7')
    scores=json.loads((p/'scores.json').read_text())
    if not scores['replayed'] or scores['design']['manifest']!=digest:
        raise ValueError('Expected the replayed mixed panel')
    out.mkdir(parents=True,exist_ok=True)
    state,touches,_,_=events(worker_log(p))
    with (p/'times.csv').open() as f:
        times={(int(r['seed']),r['arm']):r for r in csv.DictReader(f)}
    scenes={slug:{} for slug in selected.values()}
    for e in recordings(p):
        if e['seed'] not in selected:
            continue
        seed,arm=e['seed'],e['arm']
        slug=selected[seed]
        t=times[seed,arm]
        eyes=np.load(e['source'],mmap_mode='r')
        frames=[]
        memory=AngularTrack() if arm=='adaptive' else PlaneTrack()
        for i,(ack,z,obs) in enumerate(zip(e['ack'],e['outer'],e['general'],strict=True)):
            k=int(ack)
            memory.advance(obs[-1])
            if not math.isclose(memory.rate or 0.,z['rate'] or 0.,abs_tol=1e-5):
                raise ValueError('Memory differs from recording')
            current=normal_at(memory,0.).tolist() if memory.rate else None
            frames.append(dict(speed=z['closing'],gap=z.get('gap'),period=math.tau/memory.rate if memory.rate else None,
                phase='hold' if z.get('holding') else z.get('mode_sync','adaptive'),
                fix=obs[-1] is not None,outline=z['outline'],eta=z.get('phase_time'),
                estimate=current,actual=state[k][:3].tolist(),control=float(e['control_ms'][i])))
        for start in range(0,len(frames),32):
            pair=eyes[start:start+32]
            atlas=Image.new('L',(2048,256*((len(pair)+3)//4)))
            for j,eye in enumerate(pair):
                atlas.paste(Image.fromarray(np.hstack(eye)),(512*(j%4),256*(j//4)))
            atlas.save(out/f'{slug}-{arm}-{start//32}.webp',quality=84,method=3)
        touch=touches[int(e['ack'][-1])]
        scenes[slug][arm]=dict(frames=frames,seed=seed,tilt=int(t['tilt_deg']),period=float(t['period']),
            hit=bool(int(t['hit'])),seconds=float(t['seconds']),error=e['error_deg'],
            mark=touch[4:].tolist(),nose=(touch[1:4]/np.linalg.norm(touch[1:4])).tolist())
    def compact(x):
        if isinstance(x,dict):
            return {k:compact(v) for k,v in x.items()}
        if isinstance(x,list):
            return list(map(compact,x))
        return round(x,5) if isinstance(x,float) else x
    for slug,scene in scenes.items():
        if set(scene)!=({'adaptive','intercept'} if final else {'adaptive','anchor','guard'}):
            raise ValueError('Missing replay')
        (out/f'{slug}.json').write_text(json.dumps(compact(scene),allow_nan=False,separators=(',',':')))


if __name__=='__main__':
    import sys
    export(Path(sys.argv[1]),'--final' in sys.argv)
