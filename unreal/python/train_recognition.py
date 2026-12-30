"""Independent crop recognition pilot. No simulator, policy or navigation imports."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
import torch
from torch import nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parent
CLASSES = ["branching coral", "plate coral", "sea fan", "boulder", "rock arch"]
SPLITS = ("train", "train", "train", "val", "test")


def fingerprint(output):
    paths = list((ROOT / "runs").rglob("*.pt")) + list(ROOT.glob("*.csv"))
    return {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in paths if output.resolve() not in p.resolve().parents}


def crop(eye, mask):
    y, x = np.nonzero(mask)
    if len(y) < 80 or min(x.min(), y.min()) == 0 or max(x.max(), y.max()) >= 255:
        return None
    width, height = np.ptp(x)+1, np.ptp(y)+1
    if min(width, height) < 6:
        return None
    size = min(256, round(max(width, height)*1.36))
    a, b = [int(np.clip((v.min()+v.max()+1-size)//2, 0, 256-size)) for v in (x, y)]
    return np.asarray(Image.fromarray(eye[b:b+size, a:a+size]).resize((64, 64)))


def dataset(folder, split):
    pixels, labels, rejected = [], [], 0
    for i, group in enumerate(SPLITS):
        if group != split:
            continue
        for k in range(5 if split == "train" else 6):
            with np.load(folder / f"object-{k}-{i}.npz") as d:
                if (int(d["kind"]), int(d["identity"]), str(d["split"])) != (k, i, split):
                    raise ValueError("Geometry split mismatch")
                eyes = d["eyes"]
                if eyes.shape != (72, 2, 256, 256) or eyes.dtype != np.uint8:
                    raise ValueError("Expected complete pilot stereo sequence")
                masks = np.unpackbits(d["visible"], axis=-1)
                for eye, mask, row in zip(eyes, masks, d["meta"], strict=True):
                    tile = crop(eye[0], mask)
                    if tile is None:
                        rejected += 1
                        continue
                    pixels.append(tile)
                    labels.append([k, 10*k+i, *row[1:4]])
    x = torch.from_numpy(np.stack(pixels)).float()[:, None]
    x = (x-x.mean((2, 3), keepdim=True))/x.std((2, 3), keepdim=True).clamp_min(5)
    print(split, len(x), "accepted,", rejected, "rejected")
    return x, torch.tensor(labels), rejected


class Encoder(nn.Module):
    def __init__(self):
        super().__init__()
        layers = []
        for a, b in zip([1, 16, 24, 48], [16, 24, 48, 64]):
            layers.extend([nn.Conv2d(a, b, 3, 2, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU()])
        self.features = nn.Sequential(*layers, nn.AvgPool2d(2), nn.Flatten(), nn.Linear(256, 64))
        self.head = nn.Linear(64, len(CLASSES))

    def forward(self, x):
        h = self.features(x)
        return self.head(h), F.normalize(h)


def contrastive(z, ids):
    other = ~torch.eye(len(z), dtype=torch.bool)
    positive = (ids[:, None] == ids[None, :]) & other
    scores = (z @ z.T / .12).masked_fill(~other, -1e6)
    return -scores.log_softmax(1)[positive].mean()


def augment(x):
    n = len(x)
    affine = torch.zeros(n, 2, 3)
    affine[:, 0, 0] = affine[:, 1, 1] = torch.empty(n).uniform_(.89, 1.11)
    affine[:, 0, 0] *= torch.randint(2, (n,))*2-1
    affine[:, :, 2].uniform_(-.12, .12)
    grid = F.affine_grid(affine, x.size(), align_corners=False)
    x = F.grid_sample(x, grid, padding_mode="border", align_corners=False)
    return x*torch.empty(n, 1, 1, 1).uniform_(.8, 1.2) + .04*torch.randn_like(x)


@torch.no_grad()
def infer(model, x):
    model.eval()
    logits, embedding = zip(*(model(chunk) for chunk in x.split(64)))
    return torch.cat(logits).softmax(1), torch.cat(embedding)


def fit(model, train, val, epochs):
    x, y, _ = train
    groups = [torch.where(y[:, 1] == i)[0] for i in y[:, 1].unique()]
    if len(groups) != 15 or any(len(g) < 4 for g in groups):
        raise ValueError("Expected 15 distinct training structures")
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, epochs)
    known = val[1][:, 0] < 5
    best = -1
    for epoch in range(1, epochs+1):
        model.train()
        for _ in range(18):
            idx = torch.cat([g[torch.randperm(len(g))[:4]] for g in groups])
            logits, z = model(augment(x[idx]))
            loss = F.cross_entropy(logits, y[idx, 0]) + .24*contrastive(z, y[idx, 1])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        schedule.step()
        probs, _ = infer(model, val[0][known])
        score = (probs.argmax(1) == val[1][known, 0]).float().mean().item()
        print(epoch, "val accuracy", round(score, 4))
        if score > best:
            best, selected = score, epoch
            weights = {k: v.clone() for k, v in model.state_dict().items()}
    model.load_state_dict(weights)
    return selected, best


def retrieval(z, labels):
    k, ids, yaw, pitch, distance = labels.T
    gallery = (k < 5) & (yaw == 0) & (pitch == 0) & (distance == 155)
    query = (k < 5) & (ids % 10 == 4) & (distance == 240)
    if gallery.sum() != 10:
        raise ValueError("Incomplete reference gallery")
    order = (z[query] @ z[gallery].T).argsort(1, descending=True)
    ranks = (ids[gallery][order] == ids[query, None]).float().argmax(1)+1
    cosines = torch.cos(torch.deg2rad(labels[query, 2:4].double())).prod(1)
    degrees = torch.rad2deg(torch.acos(cosines.clamp(-1, 1))).round(decimals=4)

    def metrics(r):
        return dict(n=len(r), top1=(r == 1).float().mean().item(), mAP=(1/r).mean().item())

    bounds = [0, 30, 60, 90, 135, 181]
    bins = {str(a): metrics(ranks[(degrees >= a) & (degrees < b)])
            for a, b in zip(bounds, bounds[1:])}
    return dict(overall=metrics(ranks), by_min_angle=bins)


def thumbnail(x):
    return F.normalize(F.avg_pool2d(x, 4).flatten(1))


def evaluate(model, train, val, test, threshold):
    x, labels, _ = test
    k = labels[:, 0]
    known = k < 5
    probs, z = infer(model, x)
    confidence, pred = probs.max(1)
    matrix = torch.bincount(5*k[known]+pred[known], minlength=25).reshape(5, 5)
    precision = matrix.diag()/matrix.sum(0).clamp_min(1)
    recall = matrix.diag()/matrix.sum(1).clamp_min(1)
    baseline = train[1][(thumbnail(x[known]) @ thumbnail(train[0]).T).argmax(1), 0]
    gallery_labels = torch.cat([val[1], labels])
    accepted = confidence >= threshold
    return dict(confusion=matrix.tolist(), precision=precision.tolist(), recall=recall.tolist(),
                macro_f1=(2*precision*recall/(precision+recall).clamp_min(1e-8)).mean().item(),
                accuracy=(pred[known] == k[known]).float().mean().item(),
                thumbnail_accuracy=(baseline == k[known]).float().mean().item(),
                known_acceptance=accepted[known].float().mean().item(),
                tube_acceptance=accepted[~known].float().mean().item(),
                retrieval=retrieval(torch.cat([infer(model, val[0])[1], z]), gallery_labels),
                thumbnail_retrieval=retrieval(thumbnail(torch.cat([val[0], x])), gallery_labels))


def main(folder, output, epochs=32):
    torch.manual_seed(61391)
    torch.set_num_threads(4)
    output.mkdir(parents=True, exist_ok=False)
    before = fingerprint(output)
    train = dataset(folder, "train")
    val = dataset(folder, "val")
    model = Encoder()
    epoch, score = fit(model, train, val, epochs)
    probabilities, _ = infer(model, val[0][val[1][:, 0] < 5])
    threshold = probabilities.amax(1).quantile(.1, interpolation="lower").item()
    info = dict(classes=CLASSES, seed=61391, epochs=epochs, selected_epoch=epoch,
                validation_accuracy=score, threshold=threshold)
    torch.save(dict(**info, state=model.state_dict()), output / "best.pt")
    test = dataset(folder, "test")
    report = evaluate(model, train, val, test, threshold)
    if before != fingerprint(output):
        raise RuntimeError("Existing weights changed during training")
    report.update(info, rejected=[d[2] for d in (train, val, test)], unchanged_files=len(before))
    (output / "frozen.json").write_text(json.dumps(before, indent=2))
    (output / "report.json").write_text(json.dumps(report, indent=2, allow_nan=False))
    print(report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--epochs", type=int, default=32)
    main(**vars(parser.parse_args()))
