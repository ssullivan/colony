"""Compare 24 strokes of a school in contact with the live JS implementation."""
import json
import os
from pathlib import Path
import subprocess

import torch
from colony_physics import State, step, touch, water


def check(width):
    data = json.loads(subprocess.check_output(
        ["node", "touch-fixtures.cjs"], cwd=Path(__file__).resolve().parents[1],
        env={**os.environ, "COLONY_WIDTH": str(width)}))
    assert data["W"] == width

    def tensor(x):
        return torch.tensor(x, dtype=torch.float64)

    s = State(*tensor(data["init"]).unbind(-1))
    config = dict(width=width, forms=tensor(data["forms"]), arches=tensor(data["arches"]))
    terrain = dict(**config, rocks=tensor(data["rocks"]), ballast=tensor([.07, .035]+[0.]*10))
    pads, raw = touch.initial(s), None
    touched = 0
    for j, frame in enumerate(data["steps"]):
        def read(k):
            return tensor([f[k] for f in frame])

        def same(v, k):
            torch.testing.assert_close(v, read(k), atol=1e-9, rtol=0.,
                                       msg=lambda e: f"tick {j} {k} {e}")

        s, pads = touch.prepare(s, pads, ids=tensor(data["ids"]), raw=raw, **terrain)
        same(pads.signal, "pads")
        same(pads.adapt, "adapt")
        touched += int((pads.signal > 0).sum())
        skin = water.sample(s, 100+j, forms=config["forms"], width=width)
        same(torch.stack(skin, -1), "skin")
        flow = water.current(s.x, s.y, s.z, 100+j, **config)
        same(flow, "flow")
        s, residual = step(s, read("cmd"), flow=flow, pitch_command=0., return_impact=True, **terrain)
        same(torch.stack(s, -1), "state")
        raw = touch.impact(s, residual)
        same(raw, "raw")
    assert touched > 50
    print(width, "units,", touched, "active pad readings, JS and PyTorch agree")


if __name__ == "__main__":
    check(960)
    check(1440)
