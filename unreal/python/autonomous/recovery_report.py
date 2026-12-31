"""Audit collector handoffs and measure unassisted recovery on recorded swims."""
import argparse
import csv
from pathlib import Path

import torch

from .outer_audit import write
from .policy import DT
from .replay import recordings
from .swim_memory import recovery_weights


def disagreements(proposal,mentor,forced):
    valid = ~forced.bool()
    hold = (mentor[:,2]<.5)&valid
    errors = (proposal-mentor).abs()[valid]
    if not len(errors) or not errors.isfinite().all():
        raise ValueError('Need finite unforced commands')
    pitch,yaw,speed = errors.mean(0).tolist()
    return dict(valid=int(valid.sum()),slow=int(hold.sum()),
                premature=int((hold&(proposal[:,2]>1.)).sum()),
                pitch_mae=pitch,yaw_mae=yaw,speed_mae=speed)


def audit(panel):
    with (panel/'shapes.csv').open() as f:
        scores = list(csv.DictReader(f))
    for e,s in zip(recordings(panel),scores,strict=True):
        if (e['seed']!=int(s['seed']) or e['terminal']!=s['terminal']
                or e['task']['lesson']!=s['shape'] or float(s['period'])!=e['task']['spin'][0]):
            raise ValueError('Recording and score disagree')
        n = len(e['ack'])
        row = dict(panel=panel.name,arm=e['arm'],**s,ticks=n,budget_s=e['task']['limit_ticks']*DT)
        if 'learner' in e:
            recovery_weights(e)
            expected = torch.arange(n)%41<12 if e['arm']=='memory_collect' else torch.ones(n,dtype=torch.bool)
            if not torch.equal(expected,e['use_learner']):
                raise ValueError('Unexpected handoff schedule')
            row['learner_ticks'] = int((expected&~e['forced'].bool()).sum())
        if 'mentor' in e:
            # Old unassisted recordings stored the proposal as the actual
            # high-level request. Collection records both proposals separately.
            proposal = e.get('learner',e['proposed'][:,:3])
            row.update(disagreements(proposal,e['mentor'],e['forced']))
        yield e['task'],row


def report(out,groups):
    if out.exists():
        raise FileExistsError(out)
    rows = []
    for group in groups:
        reference = None
        for panel in group:
            tasks,results = zip(*audit(panel))
            if reference is not None and tasks!=reference:
                raise ValueError('Mismatched starts')
            reference = tasks
            rows.extend(results)
    if len({(r['arm'],r['seed']) for r in rows})!=len(rows):
        raise ValueError('Repeated starts')
    write(out,rows)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--group',type=Path,nargs='+',action='append',required=True,dest='groups')
    report(**vars(parser.parse_args()))
