"""Parity across every held-out motor command plus a differentiability check."""
import gzip
import json
import subprocess
from pathlib import Path

import torch
from colony_physics import impact

root = Path(__file__).resolve().parents[1]
torch.set_num_threads(1)
params = json.loads((root/'impact-weights.js').read_text().splitlines()[1].split('=', 1)[1])
model = impact.load(params).double()
with gzip.open(root/'impact-v80.json.gz') as f:
    events = [e for row in json.load(f)['test'] for e in row['events']]
x = torch.tensor([[e['x']+cmd for cmd in e['cmd']] for e in events], dtype=torch.float64,
                 requires_grad=True)
js = """
const B=require('./impact-brain'),data=require('./impact-study.cjs').dataset()
console.log(JSON.stringify(data.test.flatMap(s=>s.events.map(e=>B.compare(e.x,e.cmd)))))
"""
rows = json.loads(subprocess.check_output(['node', '-e', js], cwd=root))
y = model.predict(x)
torch.testing.assert_close(y, torch.tensor([r['predicted'] for r in rows], dtype=y.dtype),
                           atol=1e-10, rtol=0)
cost = 8*y[..., 4]+2.5*y[..., 3]+.35*(y[..., :3]-y[:, :1, :3]).norm(dim=-1)
cost[:, 1:] += .25
assert cost.argmin(1).tolist() == [r['pick'] for r in rows]
y[..., 4].sum().backward()
assert torch.isfinite(x.grad).all() and x.grad[..., -5:].abs().sum() > 0
print('Forecast and choice parity for', len(rows), 'views and', len(rows)*6, 'commands')
