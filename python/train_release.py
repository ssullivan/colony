"""Learn a one-stroke tactile world model and an otherwise matched pooled control."""
import gzip
import json
import sys
from pathlib import Path

import torch
from torch.nn import functional as F
from colony_physics import release

torch.set_num_threads(1)
source = Path(sys.argv[1] if len(sys.argv) > 1 else 'release-v81.json.gz')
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
x = torch.tensor([[e['x']+cmd for cmd in e['cmd']] for e in events])
# The third column (reef correction) is reserved for evaluation.
y = torch.tensor([e['y'] for e in events], dtype=x.dtype)[..., :2]


def train(inputs):
    torch.manual_seed(8101)
    model = release.Forecast()
    model.center.copy_(inputs.mean((0, 1)))
    model.scale.copy_(inputs.std((0, 1)).clamp_min(.05))
    optimizer = torch.optim.AdamW(model.parameters(), lr=.003)
    for epoch in range(26):
        for indices in torch.randperm(len(inputs)).split(96):
            logits, _ = model(inputs[indices])
            loss = F.binary_cross_entropy_with_logits(logits, y[indices])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
    return {k: v.tolist() for k, v in model.state_dict().items()}


out = Path(__file__).resolve().parents[1]
for name, inputs in [('ReleaseWeights', x), ('ReleasePooled', release.pool(x))]:
    file = out/('release-weights.js' if name == 'ReleaseWeights' else 'release-pooled.js')
    params = json.dumps(train(inputs), separators=(',', ':'))
    file.write_text(f"'use strict'\nconst {name}={params}\nif(typeof module!=='undefined')module.exports={name}\n")
    print(name, len(events), 'training touches')
