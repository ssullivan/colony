"""Causal warped-eye sphere recognition. No poses or simulator labels at inference."""
from collections import deque
from dataclasses import asdict

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from paired_detector import Detector, WARP, grid, retinal_uv_to_rectilinear_uv

LAGS = (0, 1, 3, 6)
SIZE = 32
XY = grid(SIZE)
RECT = torch.tensor(retinal_uv_to_rectilinear_uv((XY.numpy()+1)/2, WARP),
                    dtype=torch.float32)*2-1
RADIUS = XY.abs().amax(-1, keepdim=True)
POSITION = torch.cat((XY, RECT, RADIUS, .25+.75*RADIUS.square(),
                      .25+2.25*RADIUS.square()), -1).permute(2, 0, 1)
PIXEL = RECT.reshape(-1, 2)*128+127.5


def windows(index, start):
    """Repeat the first frame for missing history, never cross a reset."""
    return torch.maximum(index[:, None]-torch.tensor(LAGS), start[:, None])


class Pyramid(nn.Module):
    def __init__(self):
        super().__init__()
        self.base = Detector('C')

    def forward(self, eyes):
        if eyes.dtype != torch.uint8 or eyes.shape[1:] != (2, 256, 256):
            raise ValueError('Expected a batch of warped stereo G8 images')
        x = eyes.flatten(0, 1)[:, None].float()
        levels = []
        for factor in (1, 2, 4):
            image = F.avg_pool2d(x, factor) if factor > 1 else x
            score, features = self.base((image-150)/40, 'warped')
            # Stride four with first cell centered at input pixel zero.
            coords = XY+3/image.shape[-1]
            aligned = F.grid_sample(torch.cat((score[:, None], features), 1),
                                    coords.expand(len(x), -1, -1, -1),
                                    padding_mode='border', align_corners=False)
            levels.append(aligned.reshape(len(eyes), 2, 25, SIZE, SIZE).mean(1))
        return torch.cat(levels, 1)


class TemporalHead(nn.Module):
    def __init__(self):
        super().__init__()
        self.compress = nn.Sequential(nn.BatchNorm2d(75), nn.Conv2d(75, 10, 1), nn.SiLU())
        self.mix = nn.Sequential(nn.Conv2d(47, 24, 1), nn.BatchNorm2d(24), nn.SiLU(),
                                 nn.Conv2d(24, 24, 3, padding=1), nn.BatchNorm2d(24), nn.SiLU(),
                                 nn.Conv2d(24, 16, 3, padding=2, dilation=2),
                                 nn.BatchNorm2d(16), nn.SiLU(), nn.Conv2d(16, 1, 1))
        self.register_buffer('position', POSITION, persistent=False)

    def forward(self, frames):
        z = self.compress(frames.flatten(0, 1)).reshape(len(frames), -1, SIZE, SIZE)
        return self.mix(torch.cat((z, self.position.expand(len(z), -1, -1, -1)), 1)).flatten(1)


class TemporalRecognizer:
    """Call reset at the start of each swim. Output is a rectilinear pixel or None."""
    def __init__(self, path, vision):
        ck = torch.load(path, map_location='cpu', weights_only=True)
        if ck['vision'] != asdict(vision) or tuple(ck['lags']) != LAGS:
            raise ValueError('Temporal checkpoint requires matching optics and frame lags')
        self.pyramid = Pyramid().eval()
        self.pyramid.load_state_dict(ck['pyramid'])
        self.head = TemporalHead().eval()
        self.head.load_state_dict(ck['head'])
        self.threshold = ck['threshold']
        self.history = deque(maxlen=max(LAGS)+1)

    def reset(self):
        self.history.clear()

    @torch.inference_mode()
    def detect(self, eyes):
        z = self.pyramid(torch.as_tensor(eyes)[None])[0]
        self.history.appendleft(z.half())
        frames = torch.stack([self.history[min(i, len(self.history)-1)] for i in LAGS])
        score, cell = self.head(frames[None].float()).sigmoid()[0].max(0)
        return (PIXEL[cell].numpy().copy() if score >= self.threshold else None), float(score)
