"""Imitate scored first-contact swims with the plain World-backed student."""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import fingerprint
from .policy import INPUTS, HISTORY_WIDTH, WIDTH
from .replay import recordings


def demonstration(e):
    """Only the original causal policy inputs may reach the student."""
    x = e['x']
    if x.shape != (len(e['proposed']),WIDTH) or not x.isfinite().all():
        raise ValueError('Invalid student observations')
    history = torch.cat((e['applied'], e['sent']),1)
    if x[0,-HISTORY_WIDTH:].any() or not torch.equal(x[1:,-HISTORY_WIDTH:],history[:-1]):
        raise ValueError('History must contain the previous executed command')
    return dict(x=x, target=e['proposed'], imitate=~e['forced'].bool(), reward=e['reward'])


def reserve(rows,prior):
    periods = {t['spin'][0] for t in rows}
    # The same physical start on different meshes has a different seed.
    starts = {t['seed']%(61<<22) for t in rows}
    if len({(t['seed'],t['lesson'],t['mode'],t['spin'][0]) for t in rows})!=len(rows):
        raise ValueError('Duplicate demonstrations in a split')
    if not rows or periods & prior[0] or starts & prior[1]:
        raise ValueError('Each split needs independent periods and starting conditions')
    prior[0].update(periods)
    prior[1].update(starts)
    return sorted(periods)


def prepare(out,train,dev,test):
    torch.set_num_threads(1)
    out.mkdir(parents=True,exist_ok=False)
    index = dict(schema=1,inputs=INPUTS,hashes={},splits={})
    prior = set(),set()
    for name,panels in [('train',train),('dev',dev),('test',test)]:
        episodes,tasks,sources = [],[],[]
        for panel in panels:
            spec = json.loads((panel/'experiment.json').read_text())
            for key in ('world','vision','bundle'):
                if index.setdefault(key,spec[key])!=spec[key]:
                    raise ValueError('All recordings require the same observation encoder')
            for e in recordings(panel):
                task = e['task']
                if task['lesson']=='sphere':
                    continue
                if not task.get('shape_panel') or task['spin'][0]!=task['spin'][1]:
                    raise ValueError('Expected constant-speed shape trials')
                tasks.append(task)
                episodes.append(demonstration(e))
            sources.append(dict(panel=panel.name,sha256=fingerprint(panel/'swims.pt')))
        periods = reserve(tasks,prior)
        path = out/(name+'.pt')
        torch.save(episodes,path)
        index['hashes'][name] = fingerprint(path)
        index['splits'][name] = dict(sources=sources,periods=periods,swims=len(tasks),
                                    decisions=sum(len(e['x']) for e in episodes))
        print(name,len(tasks),periods,flush=True)
    (out/'index.json').write_text(json.dumps(index,indent=2))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    for name in ('train','dev','test'):
        parser.add_argument('--'+name,nargs='+',type=Path,required=True)
    prepare(**vars(parser.parse_args()))
