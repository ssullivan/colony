"""Check obstacle contact and water deflection on the v96 passage shapes."""
import json
from pathlib import Path
import subprocess
import torch
from colony_physics import water, motion

data = json.loads(subprocess.check_output(["node", "reef-forms.cjs", "delta"],
                                         cwd=Path(__file__).resolve().parents[1]))
def tensor(x):
    return torch.tensor(x, dtype=torch.float64)

for row in data:
    forms = tensor(row["forms"])
    samples = row["samples"]
    start = tensor([s["start"] for s in samples])
    velocity = tensor([.62, -.31, .44]).expand_as(start)
    flow = water.deflect(*start.unbind(-1), velocity, forms)
    end = motion._relief(*start.unbind(-1), *velocity.unbind(-1), forms)
    for result, key in [(torch.stack(end, -1), "end"), (flow, "flow")]:
        torch.testing.assert_close(result, tensor([s[key] for s in samples]), atol=1e-10, rtol=0)
    print(row["name"], len(samples), "contacts and flow probes agree")
