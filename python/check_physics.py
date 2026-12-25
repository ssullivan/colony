"""Compare independent rollouts with the current JS implementation, then test autograd."""
import json
from pathlib import Path
import subprocess

import torch

from colony_physics import State, initial, step, water

ROOT = Path(__file__).resolve().parents[1]


def parity(data, dtype, device):
    def tensor(v):
        return torch.tensor(v, dtype=dtype, device=device)

    rows = data["rows"]
    traits = tensor([r["traits"] for r in rows])
    rocks, arches = tensor(data["rocks"]), tensor(data["arches"])
    state = State(*tensor([r["start"] for r in rows]).unbind(-1))
    errors = []
    skin = None
    for t in range(len(rows[0]["steps"])):
        frames = [r["steps"][t] for r in rows]

        def read(key):
            return tensor([r[key] for r in frames])

        skin = water.sample(state, t + 100, skin)
        delta = 1e-8 if dtype == torch.float64 else 2e-5
        torch.testing.assert_close(torch.stack(skin, -1), read("skin"), atol=delta, rtol=delta)
        flow = water.current(state.x, state.y, state.z, t + 100)
        torch.testing.assert_close(flow, read("flow"), atol=delta, rtol=delta)
        assert water.channels(state, skin).shape == (16, 9)
        state = step(state, read("command"), pitch_command=read("pitch"),
                     flow=read("flow"), kelp=read("kelp"), stride=read("stride"),
                     ballast=read("ballast"), motor=traits[:, 0], agility=traits[:, 1],
                     fin=traits[:, 2], buoyancy=traits[:, 3], rocks=rocks, arches=arches)
        errors.append((torch.stack(state, -1) - read("state")).abs())
    error = torch.stack(errors, 0)
    print(device, dtype, tuple(error.shape), "peak errors",
          dict(zip(State._fields, error.amax((0, 1)).tolist())))
    limit = 1e-8 if dtype == torch.float64 else .005
    assert torch.isfinite(error).all() and error.max() < limit, error.max()


def gradients(device):
    torch.manual_seed(941)
    model = torch.nn.Linear(6, 4, device=device)
    opt = torch.optim.Adam(model.parameters(), lr=.001)
    pose = torch.tensor([360., 300., 85., .1], device=device).repeat(512, 1)
    state = initial(pose)
    before = model.weight.detach().clone()
    for _ in range(24):
        x = torch.stack((state.forward, state.side, state.down, state.press,
                         state.change, state.roll), -1)
        state = step(state, model(x).tanh())
    loss = ((state.x - 390).square() + (state.y - 303).square() + (state.z - 80).square()).mean()
    loss.backward()
    assert torch.isfinite(model.weight.grad).all()
    assert (model.weight.grad.norm(dim=1) > 0).all()
    opt.step()
    assert not torch.equal(before, model.weight)
    print("Gradients through 24 ticks for 512 swimmers and optimizer update passed")


if __name__ == "__main__":
    data = json.loads(subprocess.check_output(["node", "hydro-fixtures.cjs"], cwd=ROOT))
    for device in (["cpu", "cuda"] if torch.cuda.is_available() else ["cpu"]):
        for dtype in (torch.float64, torch.float32):
            parity(data, dtype, device)
        gradients(device)
