"""Matched recognition-only experiment. Run from the python directory."""
import json
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F

from train_recognition import ROOT, Encoder, crop, infer, fingerprint, augment, contrastive, CLASSES
from expand_recognition import sample_groups, batch, calibration
from recognition_design import structures
from reef_materials import render

RUNS = ROOT/'runs'
OUT = RUNS/'identity-v4'
BASE = RUNS/'recognition-model-v3/best.pt'
SEEDS = (337, 451, 682)


def views(split, randomized=True):
    fresh = split == 'fresh'
    folder = RUNS/('identity-confirm' if fresh else 'recognition-surfaces')
    cases = ([(i, k, split) for i in range(30, 34) for k in (0, 1, 2, 3, 4, 5, 8, 9)]
             if fresh else list(structures()))
    tiles, labels, background = [], [], []
    for i, k, group in cases:
        if group != split:
            continue
        for b in range(2):
            with np.load(folder/f'surface-{k}-{i}-{b}.npz') as d:
                if str(d['split']) != group:
                    raise ValueError('Split mismatch')
                # Shared by all specimens. Different patterns per distance and split.
                style = 10*('train', 'val', 'test', 'fresh').index(split)+b if randomized else None
                frames = list(render(d, k, i, style))
                for n, row in enumerate(d['meta']):
                    mask = frames[0][2][n]
                    patches = [crop(gray[n], mask) for _, gray, _ in frames]
                    if patches[0] is None:
                        continue
                    tiles.append(patches)
                    labels.append([k, 1000+100*k+i, *row[1:4]])
                    # Background control uses only the four corners outside the object.
                    gray = frames[0][1][n]
                    background.append(np.stack([gray[a:a+32, c:c+32] for a in (0, 224) for c in (0, 224)]))
    x = torch.from_numpy(np.stack(tiles)).float().transpose(0, 1)[:, :, None]
    x = (x-x.mean((3, 4), keepdim=True))/x.std((3, 4), keepdim=True).clamp_min(5)
    y = torch.tensor(labels, dtype=torch.float64)
    bg = torch.from_numpy(np.stack(background)).float().flatten(1)
    bg = F.normalize(bg-bg.mean(1, keepdim=True))
    print(split, randomized, len(y), flush=True)
    return x, y, bg


def references(y, count):
    k, ids, yaw, pitch, dist = y.T
    groups = []
    for identity in ids[k < 5].unique():
        near = torch.where((ids == identity) & (dist == 165))[0]
        if len(near) < count:
            raise ValueError('Insufficient reference angles')
        picks = []
        for angle in (0, 120, 240)[:count]:
            cos = torch.cos(torch.deg2rad(yaw[near]-angle))*torch.cos(torch.deg2rad(pitch[near]))
            j = cos.argmax()
            picks.append(near[j])
            near = near[torch.arange(len(near)) != j]
        groups.append(torch.stack(picks))
    return torch.stack(groups)


def confidence(scores):
    first, second = scores.topk(2).values.unbind(-1)
    return first + (first-second)


def compare(z, y, count=1, cutoff=None):
    k, ids, yaw, pitch, dist = y.T
    refs = references(y, count)
    query = (k < 5) & (dist == 265)
    sim = torch.einsum('aqd,bnrd->baqnr', z[:, query], z[:, refs]).amax(-1)
    truth = ids[query, None] == ids[refs[:, 0]]
    if not (truth.sum(1) == 1).all():
        raise ValueError('Gallery mismatch')
    rank = truth.expand_as(sim).gather(-1, sim.argsort(descending=True)).float().argmax(-1)+1
    changed = ~torch.eye(len(z), dtype=torch.bool)
    hits = (rank == 1).float()
    absent = confidence(sim.masked_fill(truth, -torch.inf))[changed]
    if cutoff is None:
        cutoff = float(absent.quantile(.95, interpolation='higher'))
    correct = hits[changed].bool() & (confidence(sim)[changed] > cutoff)
    ref = refs[truth.long().argmax(1), 0]
    a, b = torch.deg2rad(pitch[query]), torch.deg2rad(pitch[ref])
    delta = torch.deg2rad(yaw[query]-yaw[ref])
    angle = torch.rad2deg(torch.acos((a.sin()*b.sin()+a.cos()*b.cos()*delta.cos()).clamp(-1, 1)))
    by_angle = {}
    for lo, hi in [(0, 45), (45, 90), (90, 135), (135, 181)]:
        use = (angle >= lo) & (angle < hi)
        if use.any():
            by_angle[str(lo)] = [int(use.sum()), float(hits[changed][:, use].mean())]
    return dict(matrix=hits.mean(2).tolist(), mrr=float((1/rank[changed]).mean()),
                changed=float(hits[changed].mean()), unchanged=float(hits[~changed].mean()),
                by_angle=by_angle, cutoff=cutoff, accepted_correct=float(correct.float().mean()),
                absent_false=float((absent > cutoff).float().mean()),
                per_id={str(int(i)): float(hits[changed][:, ids[query] == i].mean())
                        for i in ids[query].unique()})


class ShapeEncoder(Encoder):
    def __init__(self):
        super().__init__()
        self.shape = nn.Linear(256, 64)

    def forward(self, x):
        features = self.features[:-1](x)
        return self.head(self.features[-1](features)), F.normalize(self.shape(features))


def load(path=BASE):
    state = torch.load(path, map_location='cpu', weights_only=True)
    net = ShapeEncoder() if 'shape.weight' in state['state'] else Encoder()
    net.load_state_dict(state['state'])
    return net.eval(), state


def score(net, data, val=None):
    x, y, bg = data
    p, z = infer(net, x.flatten(0, 1))
    known = y[:, 0] < 5
    threshold = calibration(p, y.repeat(4, 1)) if val is None else val['threshold']
    p, z = p.reshape(4, len(y), -1), z.reshape(4, len(y), -1)
    classes = (p[:, known].argmax(-1) == y[known, 0]).float().mean(1)
    return dict(classes=classes.tolist(), threshold=threshold,
                unknown=float((p[:, ~known].amax(-1) >= threshold).float().mean()),
                known=float((p[:, known].amax(-1) >= threshold).float().mean()),
                background=compare(bg.expand(2, -1, -1), y)['changed'],
                **{key: compare(z, y, n, val[key]['cutoff'] if val else None)
                   for key, n in [('one', 1), ('three', 3)]})

def train(net, variant, seed, data, val):
    torch.manual_seed(seed)
    if variant == 'D':
        split = ShapeEncoder()
        split.load_state_dict(net.state_dict(), strict=False)
        split.shape.load_state_dict(net.features[-1].state_dict())
        net = split
    torch.manual_seed(seed)
    x, y, _ = data
    groups = sample_groups(y)
    opt = torch.optim.AdamW(net.parameters(), lr=.00035)
    best = -1
    for epoch in range(1, 9):
        net.train()
        for _ in range(18):
            idx = batch(groups)
            styles = torch.randint(4, (len(idx),))
            # Same four appearances across all neighbors. Each identity has
            # four different poses and one instance of each treatment.
            if variant != 'B':
                styles = torch.randperm(4).repeat(len(idx)//4)
            inp = x[styles, idx]
            logits, z = net(augment(inp))
            k = y[idx, 0].long()
            known = k < 5
            ids = y[idx[known], 1]
            loss = F.cross_entropy(logits[known], k[known])-.35*logits[~known].log_softmax(1).mean()
            loss += .32*contrastive(z[known], ids)
            if variant != 'B':
                sim = z[known] @ z[known].T
                positive = (ids[:, None] == ids) & ~torch.eye(len(ids), dtype=torch.bool)
                negatives = (ids[:, None] != ids) & (k[known, None] == k[known])
                hardest = sim.masked_fill(~negatives, -2).amax(1)
                loss += .5*F.relu(hardest+.08-(sim*positive).sum(1)/3).mean()
            if variant == 'D':
                _, alt = net(x[(styles+1)%4, idx])
                loss += .12*(1-(z[known]*alt[known]).sum(1)).mean()
            opt.zero_grad()
            loss.backward()
            opt.step()
        metrics = score(net, val)
        quality = (.5*metrics['one']['changed']+.15*metrics['one']['unchanged']
                   +.25*np.mean(metrics['classes'])-.1*metrics['unknown'])
        if quality > best:
            best = float(quality)
            selected = dict(classes=CLASSES, state={k: v.clone() for k, v in net.state_dict().items()},
                            threshold=metrics['threshold'], identity_cutoff=metrics['one']['cutoff'],
                            variant=variant, seed=seed, epoch=epoch, quality=best)
    path = OUT/f'{variant}-{seed}.pt'
    torch.save(selected, path)
    print(path.name, selected['epoch'], best, flush=True)
    return selected


def run():
    torch.set_num_threads(3)
    OUT.mkdir(exist_ok=True)
    before = fingerprint(OUT)
    val = views('val')
    a = load()[0]
    baseline = score(a, val)
    original = views('test', False)
    prior = score(a, original, baseline)
    (OUT/'historical.json').write_text(json.dumps(prior, indent=2))
    print('historical baseline', prior['one']['changed'], flush=True)
    data = views('train')
    candidates = {}
    for variant in 'BCD':
        for seed in SEEDS:
            key = f'{variant}-{seed}'
            path = OUT/f'{key}.pt'
            state = load(path)[1] if path.exists() else train(load()[0], variant, seed, data, val)
            candidates[key] = state['quality']
    winner = max('BCD', key=lambda v: np.mean([candidates[f'{v}-{s}'] for s in SEEDS]))
    key = max((k for k in candidates if k.startswith(winner)), key=candidates.get)
    torch.save(load(OUT/f'{key}.pt')[1], OUT/'best.pt')
    print('validation selection', key, flush=True)
    fresh = views('fresh')
    result = {}
    for name in ['A', *candidates]:
        model = a if name == 'A' else load(OUT/f'{name}.pt')[0]
        calibration_set = score(model, val)
        result[name] = {label: score(model, d, calibration_set)
                        for label, d in [('historical', original), ('fresh', fresh)]}
        r = result[name]['fresh']
        print(name, r['one']['changed'], r['three']['changed'], r['unknown'], flush=True)
    after = fingerprint(OUT)
    if any(after.get(k) != v for k, v in before.items()):
        raise RuntimeError('Frozen file changed')
    (OUT/'frozen.json').write_text(json.dumps(before, indent=2))
    (OUT/'results.json').write_text(json.dumps(dict(winner=key, quality=candidates,
        models=result, frozen=len(before)), indent=2, allow_nan=False))


if __name__ == '__main__':
    run()
