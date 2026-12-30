"""Distributed 12,040 sample layout with the original Retina projection weights."""
import torch
from torch.nn import functional as F

# Coprime permutation spatially distributes the two resolutions, without adding
# another central peak. 662*16 + 362*4 = 12040. All pixels contribute once.
permutation = torch.arange(1024)*397 % 1024
groups = (permutation[:662], permutation[662:])
undo = permutation.argsort()


def pack(eyes):
    x = eyes.reshape(-1, 32, 8, 32, 8).transpose(2, 3).reshape(-1, 1024, 8, 8).float()
    parts = [F.avg_pool2d(x.index_select(1, g.to(x.device)), 2 << i).flatten(1)
             for i, g in enumerate(groups)]
    return torch.cat(parts, 1).reshape(*eyes.shape[:-2], 12040)/255.


def split(packed):
    return [a.reshape(*packed.shape[:-1], len(g), -1)
            for a, g in zip(packed.split([662*16, 362*4], -1), groups)]


def coarse(packed):
    means = torch.cat([p.mean(-1) for p in split(packed)], -1)
    return means.index_select(-1, undo.to(packed.device)).unflatten(-1, (32, 32))


def detail(net, packed):
    if packed.shape[1] == 2:
        packed = torch.cat([packed, packed], 1)
    tiles = []
    for i, p in enumerate(split(packed)):
        x = (p-p.mean(-1, keepdim=True)).transpose(1, 2).flatten(2)*4
        tiles.append(net.project[i+1](x).tanh())
    image = torch.cat(tiles, 1).index_select(1, undo.to(packed.device))
    return net.combine(image.transpose(1, 2).reshape(len(packed), 12, 32, 32))
