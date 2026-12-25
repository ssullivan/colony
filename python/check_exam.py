"""Exercise the existing fish school with v64 physics without touching any checkpoint."""
import sys
from pathlib import Path

import torch

sys.path.insert(0, str(Path(sys.argv[1]).resolve()))
import train
from brain import Brain
from mazes import Batch
from colony_physics.exam import Tank

torch.manual_seed(464)
train.D = "cuda" if torch.cuda.is_available() else "cpu"
train.Tank = Tank
brain = Brain().to(train.D)
opt = torch.optim.AdamW(brain.parameters())
for level in [(3, 2, 1), (3, 2, 2)]:
    maze = Batch(range(8), level, train.D)
    tank = Tank(maze.rocks, maze.floors, maze.shafts, maze.nf)
    start = maze.where[maze.b, maze.start]
    zero = torch.zeros_like(start[:, 0])
    tank.put(*start[:, :3].unbind(-1), zero, start[:, 3].long())
    tank.step(zero, zero, zero + .2, zero + .5)
    assert tank.senses().shape == (8, 9) and torch.isfinite(tank.senses()).all()
    assert (tank.roll > 0).all()
    data, info = train.swim(maze, brain, .5, True)
    assert data is not None and info["ok"] > 0, info
    before = [v.detach().clone() for v in brain.parameters()]
    loss = train.learn(brain, opt, data, 1)
    assert any((x != y).any() for x, y in zip(before, brain.parameters()))
    assert all(torch.isfinite(v).all() for v in brain.parameters())
    print(level, "teacher completion", info["ok"], "loss", loss)
