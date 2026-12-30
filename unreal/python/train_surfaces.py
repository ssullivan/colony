"""Four matched recognition conditions. Only grayscale tiles enter the network."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from expand_recognition import (expanded, load_model, challenge, calibration, paired_interval,
                                resume, identify, fraction)
from recognition_design import structures, poses
from reef_materials import CONDITIONS, render
from train_recognition import ROOT, CLASSES, crop, infer, fingerprint


def matched(folder, split):
    tiles, labels, rejected = [], [], 0
    for i, k, group in structures():
        if group != split:
            continue
        for band in range(2):
            with np.load(folder/f"surface-{k}-{i}-{band}.npz") as d:
                meta = d["meta"]
                expected = [list(poses(split))[j+band*16] for j in (0, 2, 4, 6, 8, 11, 13, 15)]
                plan = [[641500+i*113+b, y, p, r] for b, r, p, y in expected]
                if str(d["split"]) != group or not np.array_equal(meta[:, :4], plan):
                    raise ValueError("Unexpected scene or split")
                views = list(render(d, k, i))
                for n, row in enumerate(meta):
                    patches = [crop(g8[n], mask[n]) for _, g8, mask in views]
                    if patches[0] is None:
                        rejected += 1
                        continue
                    tiles.append(patches)
                    labels.append([k, 1000+100*k+i, *row[1:4]])
    x = torch.from_numpy(np.stack(tiles)).float().transpose(0, 1)[:, :, None]
    x = (x-x.mean((3, 4), keepdim=True))/x.std((3, 4), keepdim=True).clamp_min(5)
    y = torch.tensor(labels, dtype=torch.float64)
    print(split, len(y), "matched views per condition,", rejected, "excluded")
    return [(images, y, rejected) for images in x]


def flatten(sets):
    return torch.cat([d[0] for d in sets]), torch.cat([d[1] for d in sets]), sum(d[2] for d in sets)


def select(model, sets):
    # Each condition has its own gallery of the same individuals. Calibrate
    # a single threshold across appearances rather than tuning to each one.
    x, y, _ = flatten(sets)
    probs, z = infer(model, x)
    threshold = calibration(probs, y)
    ids = [identify(v, d[1])["top1"] for v, d in zip(z.chunk(4), sets, strict=True)]
    known = y[:, 0] < 5
    return (fraction(probs[known].argmax(1) == y[known, 0]), sum(ids)/4,
            fraction(probs[~known].amax(1) < threshold), threshold)


def main(runs, output, epochs=24):
    torch.manual_seed(8533)
    torch.set_num_threads(4)
    previous = runs/"recognition-model-v2b/best.pt"
    folder = runs/"recognition-surfaces"
    before = fingerprint(output)
    train = matched(folder, "train")
    val = matched(folder, "val")
    replay = expanded(runs/"recognition-expanded", "train")
    model, _ = load_model(previous)
    output.mkdir(parents=True, exist_ok=False)
    selected, history = resume(model, replay, flatten(train), val, epochs,
                               validator=select, lr=.00045)
    path = output/"best.pt"
    torch.save(dict(state=model.state_dict(), classes=CLASSES, seed=8533, epochs=epochs,
                    selected_epoch=selected["epoch"], threshold=selected["threshold"],
                    parent_sha256=before[str(previous.relative_to(ROOT))]), path)
    print("Locked", selected)
    test = matched(folder, "test")
    original = expanded(runs/"recognition-expanded", "test")
    report = dict(selected=selected, history=history, training=len(train[0][0])*4,
                  replay=len(replay[0]), validation=len(val[0][0])*4,
                  excluded_per_condition=[s[0][2] for s in (train, val, test)])
    for name, ckpt in [("current", previous), ("resumed", path)]:
        net, cutoff = load_model(ckpt)
        common = select(net, val)[-1]
        results = {}
        for condition, data in zip(CONDITIONS, test, strict=True):
            result = challenge(net, data, cutoff, common)
            results[condition] = result
            print(name, condition, result["accuracy"], result["retrieval"]["top1"],
                  result["checkpoint_acceptance"]["unknown"])
        results["Original expanded test"] = challenge(net, original, cutoff, common)
        report[name] = results
    report["paired_accuracy_delta"] = {
        c: paired_interval(report["current"][c]["by_instance"], report["resumed"][c]["by_instance"])
        for c in report["current"]}
    if before != fingerprint(output):
        raise RuntimeError("Frozen weights changed")
    report["unchanged_files"] = len(before)
    (output/"frozen.json").write_text(json.dumps(before, indent=2))
    (output/"report.json").write_text(json.dumps(report, indent=2, allow_nan=False))
    print("Unchanged files", len(before))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--runs", type=Path, default=ROOT/"runs")
    parser.add_argument("--output", type=Path, default=ROOT/"runs/recognition-model-v3")
    parser.add_argument("--epochs", type=int, default=24)
    main(**vars(parser.parse_args()))
