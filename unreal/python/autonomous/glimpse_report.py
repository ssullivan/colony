"""Join the two Horizon panels with command comparisons and new first contacts."""
import argparse
import csv
from pathlib import Path

from .benchmark import ROOT
from .outer_audit import write


def read(path):
    with path.open() as stream:
        rows = list(csv.DictReader(stream))
    by_seed = {r['seed']:r for r in rows}
    if not rows or len(by_seed)!=len(rows):
        raise ValueError(f'Empty panel or duplicate seed in {path}')
    return by_seed


def join(local, out):
    if out.exists():
        raise FileExistsError(out)
    rows = []
    changed = set()
    for panel,source in [('angles','horizon-matched'),('transfer','horizon-fresh')]:
        original = read(ROOT/(source+'.csv'))
        checks = {}
        reruns = {}
        expected = 60 if panel=='angles' else 20
        if len(original)!=expected:
            raise ValueError('Unexpected reference panel size')
        for path in (['glimpse-cubes-3'] if panel=='angles' else ['glimpse-fast-2','glimpse-vertical-1']):
            block = read(local/path/'shapes.csv')
            if reruns.keys() & block.keys() or not block.keys()<=original.keys():
                raise ValueError('Duplicate or unrelated rerun')
            reruns.update(block)
        for seed,base in original.items():
            period = base['period']
            if panel=='transfer':
                recording,arm,prefix = 'horizon-fresh-1','horizon',''
            else:
                live = base['evidence']=='live'
                recording = ('horizon-run-' if live else 'angle-follow-')+period
                arm,prefix = ('horizon' if live else 'follow'),'horizon_'
            if recording not in checks:
                checks[recording] = read(local/f'diff-glimpse-{recording}.csv')
            check = checks[recording][seed]
            keys = ('seed','shape','period','axis','spin_sign','initial_phase_deg','tilt_deg')
            if (check['source']!=arm or check['candidate']!='glimpse' or
                    any(check[k]!=base[k] for k in keys[:3])):
                raise ValueError('Wrong command comparison')
            first = check['first_change']
            if first:
                changed.add(seed)
            elif check['replay_terminal']!=base[prefix+'terminal']:
                raise ValueError('Replay outcome mismatch')
            if first and seed not in reruns:
                raise ValueError('Missing changed swim')
            row = dict(panel=panel,**{k:base[k] for k in keys},recording=recording,
                       exact_prefix_ticks=check['exact_ticks'],first_change=first,
                       evidence='live' if seed in reruns else 'replay')
            if seed in reruns and any(base[k]!=reruns[seed][k] for k in keys):
                raise ValueError('Rerun changed the target')
            for k in ('terminal','angle_deg','seconds'):
                previous = base[prefix+k]
                row['horizon_'+k] = previous
                row['glimpse_'+k] = reruns[seed][k] if seed in reruns else previous
            rows.append(row)
    if len(rows)!=80 or len({r['seed'] for r in rows})!=80:
        raise ValueError('Expected 80 distinct matched starts')
    write(out,rows)
    print('Changes',len(changed),'Hits',sum(r['glimpse_terminal']=='paint' for r in rows))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('local',type=Path)
    parser.add_argument('out',type=Path)
    join(**vars(parser.parse_args()))
