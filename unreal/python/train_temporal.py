"""Fit only a temporal sphere head on disjoint Unreal challenge swims."""
import argparse
import json
from dataclasses import asdict, replace
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from binocular import Rig
from score_coral import labels
from score_interception import direction
from temporal_recognition import LAGS, PIXEL, SIZE, Pyramid, TemporalHead, WARP, windows

VISION = replace(WARP, encoder='matched')
RIG = Rig()


def rays(pixel):
    yz = (pixel-127.5)*torch.tensor([1., -1.])/RIG.focal
    return F.normalize(torch.cat((torch.ones_like(yz[..., :1]), yz), -1), dim=-1)


def episode(folder, i, truth):
    if json.loads((folder/'vision.json').read_text()) != asdict(VISION):
        raise ValueError('Expected matched 1024 warped recordings')
    if json.loads((folder/'perception.json').read_text()) != dict(native_retina=False, challenges=True):
        raise ValueError('Expected standard tracker on challenge swims')
    path = folder/f'gaze-{i}-learned.json'
    data = json.loads(path.read_text())
    rows = data['diagnostic']
    eyes = np.load(path.with_suffix('.npy'), mmap_mode='c')
    if len(rows) != len(eyes) or len(set(r['ack'] for r in rows)) != len(rows):
        raise ValueError('Frame/label mismatch')
    camera, blocked, current = [], [], []
    for t, row in enumerate(rows):
        n, yaw, pitch = truth[row['ack']]
        camera.append(RIG.camera(row['pose'], 0).numpy().T@direction(np.radians([yaw, pitch])))
        blocked.append(n)
        pixel = row['observed'] if t < 40 else row['confirmed']
        current.append(pixel if pixel is not None else [np.nan, np.nan])
    cam = torch.tensor(np.array(camera), dtype=torch.float32)
    inside = cam[:, 1:].abs().amax(1)*RIG.focal < 123.5*cam[:, 0]
    n = torch.tensor(blocked)
    small = data['seed']%3 == 0
    distance = torch.tensor([r['distance'] for r in rows])
    return torch.from_numpy(eyes), dict(cam=cam, blocked=n, inside=inside,
        visible=inside & (n <= 256), current=torch.tensor(current, dtype=torch.float32),
        seed=torch.full_like(n, data['seed']), small=torch.full_like(inside, small),
        tiny=distance*np.sin(np.radians(2.5)) >= (.23 if small else .425))


@torch.no_grad()
def extract(base, folder, indices):
    truth = labels(folder)
    features, records = [], []
    start = 0
    for i in indices:
        eyes, record = episode(folder, i, truth)
        record['start'] = torch.full_like(record['seed'], start)
        start += len(eyes)
        records.append(record)
        features.extend(base(batch).half() for batch in eyes.split(12))
        print('encoded', i, len(eyes), int(record['visible'].sum()), flush=True)
    return torch.cat(features), {k: torch.cat([r[k] for r in records]) for k in records[0]}


def alignment(pixels, record):
    return (rays(pixels)*record['cam']).sum(-1)


def metrics(record, pixels):
    seen = pixels.isfinite().all(1)
    v, n = record['visible'], record['blocked']
    cosine = alignment(pixels, record)
    good = seen & (cosine >= np.cos(np.radians(8)))
    cases = dict(all=v, small=v & record['small'], tiny=v & record['tiny'],
                 partial=v & (n > 0), quarter=v & (n >= 128),
                 small_partial=v & record['small'] & (n > 0),
                 heavy=record['inside'] & (n > 256) & (n < 512))
    result = {k: [int((mask & good).sum()), int(mask.sum())] for k, mask in cases.items()}
    blank = (n == 512) | ~record['inside']
    result['blank_calls'] = [int((seen & blank).sum()), int(blank.sum())]
    result['full_calls'] = [int((seen & (n == 512)).sum()), int((n == 512).sum())]
    result['precision'] = [int((good & v).sum()), int((seen & (v | blank)).sum())]
    result['strict'] = [int((v & (cosine >= np.cos(np.radians(4)))).sum()), int(v.sum())]
    return result


@torch.no_grad()
def predict(head, data, repeat=False):
    x, r = data
    idx = windows(torch.arange(len(x)), r['start'])
    if repeat:
        idx = idx[:, :1].expand_as(idx)
    scores, cells = torch.cat([head(x[b].float()) for b in idx.split(24)]).sigmoid().max(1)
    return scores, PIXEL[cells]


def calibrate(data, scores, pixels):
    r = data[1]
    v = r['visible']
    blank = ~r['inside'] | (r['blocked'] == 512)
    good = v & (alignment(pixels, r) >= np.cos(np.radians(8)))
    thresholds = torch.linspace(0, 1, 501)
    call = scores[:, None] >= thresholds
    tp = (call & good[:, None]).sum(0)
    f1 = 2*tp/(v.sum()+(call & (v | blank)[:, None]).sum(0)).clamp_min(1)
    f1[(call & blank[:, None]).sum(0) > .05*blank.sum()] = -1
    best = f1.argmax()
    return float(f1[best]), float(thresholds[best])


def fit(base, train, val, out, steps, seed):
    head = TemporalHead()
    opt = torch.optim.AdamW(head.parameters(), lr=.003)
    x, r = train
    v = r['visible']
    usable = torch.where(v | ~r['inside'] | (r['blocked'] == 512))[0]
    similarity = r['cam']@rays(PIXEL).T
    nearest = similarity.argmax(1)
    positive = (similarity >= np.cos(np.radians(2.5)))
    positive.scatter_(1, nearest[:, None], True)
    positive &= v[:, None]
    negative = (similarity < np.cos(np.radians(5))) | ~v[:, None]
    best = -1
    for step in range(1, steps+1):
        head.train()
        ids = usable[torch.randint(len(usable), (16,))]
        batch = x[windows(ids, r['start'][ids])].float()
        pos, neg = positive[ids], negative[ids]
        if torch.rand(()) < .5:
            batch = batch.flip(-1)
            pos, neg = [m.reshape(-1, SIZE, SIZE).flip(-1).flatten(1) for m in (pos, neg)]
        logits = head(batch)
        fg = F.softplus(-logits)*torch.sigmoid(-logits).square()
        bg = F.softplus(logits)*torch.sigmoid(logits).square()
        loss = ((fg*pos).sum(1)/pos.sum(1).clamp_min(1)).mean()+12*(bg*neg).mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
        if step%100 == 0 or step == steps:
            f1, threshold = calibrate(val, *predict(head.eval(), val))
            print('step', step, 'validation', f1, threshold, flush=True)
            if f1 > best:
                best = f1
                torch.save(dict(head=head.state_dict(), pyramid=base.state_dict(), vision=asdict(VISION),
                                threshold=threshold, lags=LAGS, step=step, seed=seed, validation=f1,
                                train=r['seed'].unique().tolist(), val=val[1]['seed'].unique().tolist()),
                           out/'best.pt')


def evaluate(head, data, threshold, out, name):
    r = data[1]
    scores, pixels = predict(head, data)
    repeated, static = predict(head, data, True)
    pixels[scores < threshold] = torch.nan
    static[repeated < threshold] = torch.nan
    results = {}
    for key, p in [('tracker', r['current']), ('temporal', pixels), ('repeat', static)]:
        results[key] = metrics(r, p)
        print(name, key, results[key], flush=True)
        for seed in r['seed'].unique().tolist():
            mask = r['seed'] == seed
            results.setdefault('swims', {}).setdefault(seed, {})[key] = metrics(
                {k: a[mask] for k, a in r.items()}, p[mask])
    (out/f'{name}.json').write_text(json.dumps(results, indent=2))
    np.savez(out/f'{name}.npz', **r, temporal=pixels, scores=scores, repeat=static)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--encoder', type=Path, default=Path('python/runs/paired-detector-1/C-451.pt'))
    parser.add_argument('--history', type=Path)
    parser.add_argument('--steps', type=int, default=600)
    parser.add_argument('--seed', type=int, default=451)
    parser.add_argument('--fit-only', action='store_true')
    parser.add_argument('--evaluate', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(4)
    torch.manual_seed(args.seed)
    out = args.out
    base = Pyramid().eval().requires_grad_(False)
    if not args.evaluate:
        out.mkdir(parents=True, exist_ok=False)
        base.base.load_state_dict(torch.load(args.encoder, weights_only=True)['state'])
        train = extract(base, args.folder, range(12))
        val = extract(base, args.folder, range(12, 15))
        if set(train[1]['seed'].tolist()) & set(val[1]['seed'].tolist()):
            raise ValueError('Repeated validation seed')
        fit(base, train, val, out, args.steps, args.seed)
        del train, val
        if args.fit_only:
            return
    ck = torch.load(out/'best.pt', weights_only=True)
    base.load_state_dict(ck['pyramid'])
    head = TemporalHead().eval()
    head.load_state_dict(ck['head'])
    seen = set(ck['train']+ck['val'])
    for name, folder, start in [('test', args.folder, 15), ('historical', args.history, 0)]:
        if folder is None:
            continue
        data = extract(base, folder, range(start, start+6))
        seeds = set(data[1]['seed'].tolist())
        if seen & seeds or len(seeds) != 6:
            raise ValueError('Repeated test seed')
        seen.update(seeds)
        evaluate(head, data, ck['threshold'], out, name)


if __name__ == '__main__':
    main()
