"""Estimate target shape, center, size and facing paint in a single eye crop."""
import torch
from torch import nn


class FacetReader(nn.Module):
    def __init__(self):
        super().__init__()
        layers = []
        channels = 1
        for width in (16, 32, 48):
            layers.extend([nn.Conv2d(channels, width, 3, padding=1),
                           nn.BatchNorm2d(width), nn.SiLU(), nn.MaxPool2d(2)])
            channels = width
        self.net = nn.Sequential(*layers, nn.Flatten(), nn.Linear(48*4*4, 128),
                                 nn.SiLU(), nn.Linear(128, 13))

    def forward(self, images):
        return self.net((images-155.)/55.).split([6,3,1,3], dim=1)
