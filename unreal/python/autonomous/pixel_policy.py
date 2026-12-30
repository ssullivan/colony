"""A trainable stereo encoder and recurrent controller for a complete swim."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from .benchmark import fingerprint
from .policy import Student, HISTORY_WIDTH


def retina(eyes):
    if eyes.ndim!=4 or eyes.shape[1:]!=(2,256,256) or eyes.dtype!=torch.uint8:
        raise ValueError('Expected a batch of stereo byte images')
    return F.avg_pool2d(eyes.float(),8).round().byte()


class PixelStudent(Student):
    def __init__(self,hidden=96):
        super().__init__(hidden=hidden,recurrent=True,absolute_steering=True)
        self.encoder = nn.Sequential(
            nn.Conv2d(2,12,5,2,2),nn.SiLU(),
            nn.Conv2d(12,24,3,2,1),nn.SiLU(),
            nn.Conv2d(24,16,3,1,1),nn.SiLU(),
            nn.Flatten(),nn.Linear(16*8*8,64),nn.LayerNorm(64),nn.SiLU())
        self.localize = nn.Linear(64,2)

    def vision(self,frames):
        return self.encoder((frames.float()-180.)/40.)

    def encode_eyes(self,eyes):
        return self.vision(retina(torch.as_tensor(eyes)[None]))[0]

    def beliefs(self,observations,state=None):
        # No direct shortcut from a demonstrated request to the next one.
        x = observations.clone()
        x[..., -HISTORY_WIDTH:-HISTORY_WIDTH+4] = 0.
        return super().beliefs(x,state)


def prepare(dataset,panels,out):
    from .replay import recordings
    torch.set_num_threads(2)
    index = json.loads((dataset/'index.json').read_text())
    out.mkdir(parents=True,exist_ok=False)
    for split in ('train','dev','test'):
        swims = []
        for info in index['splits'][split]['sources']:
            path = panels/info['panel']
            if fingerprint(path/'swims.pt')!=info['sha256']:
                raise ValueError('Changed demonstration')
            for e in recordings(path):
                if e['task']['lesson']=='sphere':
                    continue
                images = np.load(e['source'],mmap_mode='c')
                n = len(e['x'])
                if len(images)!=n+1 or len(e['sight'])!=n:
                    raise ValueError('Eye and action sequences do not align')
                frames = torch.cat([retina(chunk) for chunk in torch.from_numpy(images[:n]).split(64)])
                swims.append(dict(frames=frames,sight=e['sight'].clone()))
        if len(swims)!=index['splits'][split]['swims']:
            raise ValueError('Missing training sequences')
        torch.save(dict(dataset_sha256=fingerprint(dataset/'index.json'),swims=swims),out/(split+'.pt'))
        print(split,len(swims),sum(len(e['frames']) for e in swims),flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser(description=__doc__)
    for name in ('dataset','panels','out'):
        p.add_argument(name,type=Path)
    prepare(**vars(p.parse_args()))
