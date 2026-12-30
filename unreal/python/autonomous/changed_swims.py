"""Identify starts needing new Unreal runs and report replay evidence separately."""
import argparse
from pathlib import Path

from .interception import verify
from .facet_control import VARIANTS
from .outer_audit import write
from .replay import recordings


def compare(panel,recorded_arm,arm,out):
    if out.exists():
        raise FileExistsError(out)
    episodes = recordings(panel)
    seeds = [e['task']['seed'] for e in episodes]
    if len(seeds)!=len(set(seeds)) or any(e['arm']!=recorded_arm for e in episodes):
        raise ValueError('Expected a single arm with distinct seeds')
    changes = verify(panel,arm,recorded_arm=recorded_arm,collect_changes=True)
    rows = []
    for e in episodes:
        task = e['task']
        seed = task['seed']
        rows.append(dict(seed=seed,shape=task['lesson'],period=task['spin'][0],
                         source=recorded_arm,candidate=arm,first_change=changes.get(seed),
                         exact_ticks=changes.get(seed,len(e['applied'])),
                         replay_terminal=e['terminal'] if seed not in changes else None))
    write(out,rows)
    print('Requires live trials:',*changes)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('panel',type=Path)
    p.add_argument('recorded_arm',choices=VARIANTS)
    p.add_argument('arm',choices=VARIANTS)
    p.add_argument('out',type=Path)
    compare(**vars(p.parse_args()))
