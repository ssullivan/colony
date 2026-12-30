"""Check optimized controller decisions on the exact inputs from the reference trials."""
import argparse
import contextlib
import io
import json
from pathlib import Path
import control_fast

from compare_control import comparable
from control_replay import run


def verify(reference,out):
    trials = json.loads((reference/'results.json').read_text())['trials']
    out.mkdir(exist_ok=True,parents=True)
    records = {}
    target = out/'replay.json'
    if target.exists():
        raise FileExistsError('Choose a fresh replay folder to avoid reusing old verification results')
    if not trials:
        raise ValueError('No trials to verify')
    for block,trial in sorted(trials.items()):
        folder = Path(trial['folder'])
        for arm in ('current','directional'):
            if not trial[arm]:
                raise ValueError(f'Missing scores for {block}/{arm}')
            for index in range(len(trial[arm])):
                path = folder/f'gaze-{index}-{arm}.json'
                key = block+'/'+path.name
                dest = out/'last.json'
                with contextlib.redirect_stdout(io.StringIO()):
                    run(path,dest)
                a,b = (json.loads(p.read_text())['diagnostic'] for p in (path,dest))
                changed = {}
                for i,(x,y) in enumerate(zip(a,b)):
                    comparable(x)
                    comparable(y)
                    for field in x.keys()|y.keys():
                        if x.get(field)!=y.get(field):
                            changed.setdefault(field,[]).append(i)
                result = dict(n=len(a),frames=len(b)-len(a),changed=changed,
                              options=control_fast.settings())
                records[key] = result
                target.write_text(json.dumps(records,indent=2))
                print(key,len(a),list(changed),flush=True)
    failures = sum(bool(r['frames'] or r['changed']) for r in records.values())
    print('Swims',len(records),'frames',sum(r['n'] for r in records.values()),'changed swims',failures)
    if failures:
        raise SystemExit(1)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('reference',type=Path)
    parser.add_argument('out',type=Path)
    verify(**vars(parser.parse_args()))
