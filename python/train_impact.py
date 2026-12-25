"""Train on the first twelve seas. The six motor commands stay together per view."""
import gzip
import json
import sys
from pathlib import Path

import torch
from torch.nn import functional as F
from colony_physics.impact import Forecast

torch.set_num_threads(1)
torch.manual_seed(8001)
source = Path(sys.argv[1] if len(sys.argv) > 1 else 'impact-v80.json.gz')
if source.is_dir():
    training = []
    for i in range(12):
        with gzip.open(source/f'{i}.json.gz') as f:
            training.append(json.load(f))
else:
    with gzip.open(source) as f:
        training = json.load(f)['training']
assert [row['seed'] for row in training] == [f'shoal-turn-train-{i}' for i in range(12)]
events = [e for row in training for e in row['events']]
x = torch.tensor([[e['x'] + cmd for cmd in e['cmd']] for e in events])
y = torch.tensor([[p[-1] for p in e['paths']] for e in events])
y[..., :3] /= 10
y[..., 3:] = y[..., 3:].clamp_max(1)
model = Forecast()
model.center.copy_(x.mean((0, 1)))
model.scale.copy_(x.std((0, 1)).clamp_min(.1))
optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
for epoch in range(40):
    for indices in torch.randperm(len(x)).split(64):
        pred, target = model(x[indices]), y[indices]
        motion = F.mse_loss(pred[..., :3], target[..., :3])
        risk = F.binary_cross_entropy_with_logits(pred[..., 3:], target[..., 3:])
        # Emphasize the change in outcome when the motor command changes.
        residual = pred[..., 3:].sigmoid() - target[..., 3:]
        changes = (residual-residual.mean(1, keepdim=True)).square().mean()
        loss = 3*motion + risk + 2*changes
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
params = {k: v.tolist() for k, v in model.state_dict().items()}
out = Path(__file__).resolve().parents[1]/'impact-weights.js'
out.write_text("'use strict'\nconst ImpactWeights=" + json.dumps(params, separators=(',', ':')) +
               "\nif(typeof module!=='undefined')module.exports=ImpactWeights\n")
print(len(events), 'training views,', sum(p.numel() for p in model.parameters()), 'parameters')
