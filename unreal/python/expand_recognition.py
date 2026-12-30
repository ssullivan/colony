"""Continue only the object encoder, then compare both checkpoints on paired views."""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F

from recognition_design import NAMES, poses, structures
from train_recognition import (ROOT, CLASSES, Encoder, augment, contrastive, crop,
                               dataset, evaluate, fingerprint, infer)


def expanded(folder, split):
    tiles, labels, rejected = [], [], {}
    for i, k, partition in structures():
        if partition != split:
            continue
        path = folder / f"object-{k}-{i}.npz"
        with np.load(path) as d:
            if (int(d["identity"]), int(d["kind"]), str(d["split"])) != (i, k, split):
                raise ValueError(f"Unexpected partition in {path}")
            eyes, rows = d["eyes"], d["meta"]
            expected = [[641500+i*113+b, y, p, r] for b, r, p, y in poses(split)]
            if not np.array_equal(rows[:, :4], expected):
                raise ValueError(f"Unexpected seed or pose in {path}")
            masks = np.unpackbits(d["visible"], axis=-1)
            if (eyes.shape != (len(expected), 2, 256, 256) or eyes.dtype != np.uint8
                    or not np.all(np.any(eyes[:, 0] != eyes[:, 1], axis=(1, 2)))
                    or not np.array_equal(masks.sum((1, 2)), rows[:, -1])):
                raise ValueError(f"Corrupt capture in {path}")
            for eye, mask, row in zip(eyes, masks, rows, strict=True):
                tile = crop(eye[0], mask)
                if tile is None:
                    rejected[path.name] = rejected.get(path.name, 0)+1
                    continue
                tiles.append(tile)
                # Disjoint from the pilot's 0..54 keys even for class zero.
                labels.append([k, 1000+100*k+i, *row[1:4]])
    x = torch.from_numpy(np.stack(tiles)).float()[:, None]
    x = (x-x.mean((2, 3), keepdim=True))/x.std((2, 3), keepdim=True).clamp_min(5)
    print(split, len(x), "new crops,", sum(rejected.values()), "filtered")
    return x, torch.tensor(labels, dtype=torch.float64), rejected


def identify(z, labels):
    k, ids, yaw, pitch, distance = labels.T
    known = k < 5
    gallery = known & (distance == 165) & (yaw == 0) & (pitch == 0)
    query = known & (distance == 265)
    fallback = []
    for i in ids[known].unique():
        count = int((gallery & (ids == i)).sum())
        if count > 1:
            raise ValueError("Duplicate frontal reference")
        if not count:
            # A clipped frontal exposure cannot be used. Choose by pose only.
            options = torch.where((ids == i) & (distance == 165))[0]
            if not len(options):
                raise ValueError("Missing near reference")
            angles = torch.deg2rad(labels[options, 2:4].double())
            j = options[torch.cos(angles).prod(1).argmax()]
            gallery[j] = True
            fallback.append(int(i))
    order = (z[query] @ z[gallery].T).argsort(1, descending=True)
    ranks = (ids[gallery][order] == ids[query, None]).float().argmax(1)+1
    return dict(fallback=fallback, gallery=int(gallery.sum()), queries=len(ranks),
                top1=float((ranks == 1).float().mean()), mAP=float((1/ranks).mean()))


def calibration(probs, y):
    return float(probs[y[:, 0] < 5].amax(1).quantile(.1, interpolation="lower"))


def sample_groups(labels):
    # Four views per identity, three individuals per known class and two per negative family.
    groups = {}
    for k in labels[:, 0].unique().tolist():
        ids = labels[labels[:, 0] == k, 1].unique()
        groups[k] = [torch.where(labels[:, 1] == i)[0] for i in ids]
    if set(groups) != {0, 1, 2, 3, 4, 6, 7} or any(len(g) < 4 for gs in groups.values() for g in gs):
        raise ValueError("Unexpected training data")
    return groups


def batch(groups):
    indices = []
    for k, gs in groups.items():
        for j in torch.randperm(len(gs))[:3 if k < 5 else 2]:
            g = gs[j]
            indices.append(g[torch.randperm(len(g))[:4]])
    return torch.cat(indices)


def validate(model, val):
    probs, z = infer(model, val[0])
    y = val[1]
    known = y[:, 0] < 5
    acc = float((probs[known].argmax(1) == y[known, 0]).float().mean())
    top1 = identify(z, y)["top1"]
    threshold = calibration(probs, y)
    reject = float((probs[~known].amax(1) < threshold).float().mean())
    return acc, top1, reject, threshold


def resume(model, old, new, val, epochs, validator=validate, lr=.0008):
    x = torch.cat([old[0], new[0]])
    labels = torch.cat([old[1], new[1]])
    groups = sample_groups(labels)
    opt = torch.optim.AdamW(model.parameters(), lr=lr)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    best, history = -1, []
    for epoch in range(1, epochs+1):
        model.train()
        for _ in range(44):
            idx = batch(groups)
            logits, z = model(augment(x[idx]))
            classes = labels[idx, 0].long()
            known = classes < 5
            # Encourage uncertainty on auxiliary families without adding known classes.
            uniform = -logits[~known].log_softmax(1).mean()
            loss = (F.cross_entropy(logits[known], classes[known]) + .35*uniform
                    + .32*contrastive(z[known], labels[idx[known], 1]))
            opt.zero_grad()
            loss.backward()
            opt.step()
        scheduler.step()
        acc, top1, reject, threshold = validator(model, val)
        score = .6*acc+.25*top1+.15*reject
        history.append(dict(epoch=epoch, accuracy=acc, top1=top1, rejection=reject,
                            threshold=threshold, score=score))
        print(epoch, "val accuracy / identity / rejection", round(acc, 3), round(top1, 3), round(reject, 3))
        if score > best:
            weights = {k: v.clone() for k, v in model.state_dict().items()}
            selected, best = history[-1], score
    model.load_state_dict(weights)
    return selected, history

def fraction(values):
    return float(values.float().mean())


def challenge(model, test, threshold, matched):
    x, y, _ = test
    probs, z = infer(model, x)
    k = y[:, 0].long()
    known = k < 5
    confidence, pred = probs.max(1)
    correct = pred == k
    steep = y[:, 3].abs() >= 50
    matrix = torch.bincount(5*k[known]+pred[known], minlength=25).reshape(5, 5)
    f1 = 2*matrix.diag()/(matrix.sum(0)+matrix.sum(1)).clamp_min(1)

    def acceptance(cut):
        accept = confidence >= cut
        return dict(threshold=cut, known=fraction(accept[known]), unknown=fraction(accept[~known]),
                    correct_and_accepted=fraction((correct & accept)[known]),
                    by_family={NAMES[i]: fraction(accept[k == i]) for i in (5, 8, 9)})

    return dict(accuracy=fraction(correct[known]), macro_f1=float(f1.mean()),
                confusion=matrix.tolist(), steep_accuracy=fraction(correct[known & steep]),
                known=int(known.sum()), steep=int((known & steep).sum()), unknown=int((~known).sum()),
                by_instance={str(int(i)): fraction(correct[y[:, 1] == i]) for i in y[known, 1].unique()},
                retrieval=identify(z, y), checkpoint_acceptance=acceptance(threshold),
                recalibrated_acceptance=acceptance(matched))


def paired_interval(a, b):
    # Sample whole test structures with replacement inside each of the five classes.
    deltas = np.array([[b[str(1000+k*100+i)]-a[str(1000+k*100+i)]
                        for i in range(22, 26)] for k in range(5)])
    idx = np.random.default_rng(7142).integers(0, 4, (5000, 5, 4))
    samples = deltas[np.arange(5)[:, None], idx].mean(axis=(1, 2))
    return dict(mean=float(deltas.mean()), interval95=np.percentile(samples, [2.5, 97.5]).tolist())


def load_model(path):
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    if checkpoint["classes"] != CLASSES:
        raise ValueError("Checkpoint vocabulary changed")
    model = Encoder()
    model.load_state_dict(checkpoint["state"])
    return model, checkpoint["threshold"]


def main(runs, output, epochs=32, wait_test=False):
    output = output.resolve()
    torch.manual_seed(7142)
    torch.set_num_threads(4)
    pilot = runs / "recognition-pilot"
    folder = runs / "recognition-expanded"
    previous = runs / "recognition-model-v1/best.pt"
    before = fingerprint(output)
    old = dataset(pilot, "train")
    train = expanded(folder, "train")
    val = expanded(folder, "val")
    model, _ = load_model(previous)
    output.mkdir(parents=True, exist_ok=False)
    selected, history = resume(model, old, train, val, epochs)
    path = output / "best.pt"
    torch.save(dict(classes=CLASSES, state=model.state_dict(), seed=7142, epochs=epochs,
                    selected_epoch=selected["epoch"], threshold=selected["threshold"],
                    parent_sha256=before[str(previous.relative_to(ROOT))]), path)
    # Open test views only once the checkpoint and threshold have been locked.
    old_val, old_test = dataset(pilot, "val"), dataset(pilot, "test")
    if wait_test:
        print("Checkpoint saved. Waiting for the final test capture.")
        for _ in range(180):
            if (folder / "object-9-25.npz").exists():
                time.sleep(2)
                break
            time.sleep(5)
        else:
            raise TimeoutError("Test capture not complete")
    test = expanded(folder, "test")
    report = dict(selected=selected, history=history, filtered=[train[2], val[2], test[2]],
                  training_views=len(old[0])+len(train[0]), validation_views=len(val[0]))
    for key, checkpoint in [("pilot", previous), ("expanded", path)]:
        net, threshold = load_model(checkpoint)
        matched = calibration(infer(net, val[0])[0], val[1])
        report[key] = dict(original=evaluate(net, old, old_val, old_test, threshold),
                           challenge=challenge(net, test, threshold, matched))
        print(key, report[key]["challenge"])
    report["paired_accuracy_delta"] = paired_interval(
        *(report[key]["challenge"]["by_instance"] for key in ("pilot", "expanded")))
    if before != fingerprint(output):
        raise RuntimeError("Existing weights changed")
    report["unchanged_files"] = len(before)
    (output / "frozen.json").write_text(json.dumps(before, indent=2))
    (output / "report.json").write_text(json.dumps(report, indent=2, allow_nan=False))
    print("Selected", selected, "unchanged", len(before))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=Path, default=ROOT / "runs")
    parser.add_argument("--output", type=Path, default=ROOT / "runs/recognition-model-v2")
    parser.add_argument("--wait-test", action="store_true")
    parser.add_argument("--epochs", type=int, default=32)
    main(**vars(parser.parse_args()))
