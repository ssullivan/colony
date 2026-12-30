"""Offline action imitation with camera measurements instead of the World code."""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import fingerprint
from .distill_shapes import demonstration
from .imitation import batch, evaluate, fit
from .replay import recordings


def observe(e):
    data = demonstration(e)
    # The first three timing columns describe a visible patch, followed
    # by estimated gap and forward speed. Do not copy the teacher request
    # or the controller's timing plan. Motion is a causal visual forecast.
    features = torch.cat((e['sight'],e['timing'][:,:5],e['motion'].flatten(1)),1)
    if features.shape[1]!=23 or not features.isfinite().all():
        raise ValueError('Expected stereo sight, paint and seven crossing predictions')
    x = data['x'].clone()
    x[:,:64] = 0.
    x[:,:23] = features
    data['x'] = x
    return data


def probe(dataset,panels,out,epochs=45,hidden=64,seed=73):
    if out.exists():
        raise FileExistsError(out)
    torch.set_num_threads(1)
    index = json.loads((dataset/'index.json').read_text())
    def split(name):
        episodes = []
        for source in index['splits'][name]['sources']:
            path = panels/source['panel']
            if fingerprint(path/'swims.pt')!=source['sha256']:
                raise ValueError('Changed observations')
            episodes.extend(observe(e) for e in recordings(path) if e['task']['lesson']!='sphere')
        return batch(episodes)
    train,dev = split('train'),split('dev')
    nets,report = {},{}
    for name,recurrent in [('memoryless',False),('recurrent',True)]:
        arch = dict(hidden=hidden,recurrent=recurrent,residual_speed=True)
        net,log = fit(train,dev,arch,epochs,seed)
        nets[name] = net
        report[name] = dict(architecture=arch,selected_epoch=log['selected_epoch'])
        print(name,log['selected_epoch'],flush=True)
    test = split('test')
    for name,net in nets.items():
        report[name]['test'] = evaluate(net,test)
        print(name,report[name]['test']['changes'])
    # These inputs are deliberately incompatible with the World policy.
    # Save metrics only, never a deployable checkpoint with the wrong layout.
    out.write_text(json.dumps(dict(models=report,epochs=epochs,seed=seed),indent=2,allow_nan=False))


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('dataset','panels','out'):
        parser.add_argument(name,type=Path)
    probe(**vars(parser.parse_args()))
