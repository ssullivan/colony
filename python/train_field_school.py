"""Fit the same objective with and without recurrent memory, using training seas only."""
import argparse
import gzip
import json
from pathlib import Path

import torch
from torch.nn import functional as F
from colony_physics.field_school import Forecast


def examples(directory):
    # Each block scores up to 64 consecutive observations. Reconstruct up
    # to 32 leading strokes for context, without counting any label twice.
    xs, ys, masks = [], [], []
    training = None
    if directory.is_file():
        with gzip.open(directory) as src:
            training = json.load(src)["training"]
    for i in range(12):
        if training is None:
            with gzip.open(directory / f"{i}.json.gz") as src:
                sea = json.load(src)
        else:
            sea = training[i]
        assert sea["seed"] == f"field-train-{i}"
        for segment in sea["traces"]:
            if len(segment["rows"]) <= 16:
                continue
            seq = torch.tensor(segment["rows"], dtype=torch.float32)[:, :4]
            target = (seq[1:, 0].unfold(0, 16, 1).amax(-1) == 16).float()
            mask = seq[:-16, 0] <= 12
            for t in range(0, len(target), 64):
                start = max(0, t-32)
                end = min(len(target), t+64)
                if not mask[t:end].any():
                    continue
                valid = mask[start:end].clone()
                valid[:t-start] = False
                xs.append(seq[start:end])
                ys.append(target[start:end])
                masks.append(valid)
    return tuple(torch.nn.utils.rnn.pad_sequence(batch, batch_first=True) for batch in (xs, ys, masks))


def fit(data, recurrent):
    torch.manual_seed(7901)
    x, y, valid = data
    model = Forecast(recurrent)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.009)
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, 20, eta_min=.001)
    for epoch in range(20):
        loss_sum = 0.
        for ids in torch.randperm(len(x)).split(96):
            optimizer.zero_grad()
            logits, _ = model(x[ids])
            loss = F.binary_cross_entropy_with_logits(logits[valid[ids]], y[ids][valid[ids]], reduction='sum')
            (loss/3500).backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
            optimizer.step()
            loss_sum += loss.item()
        schedule.step()
        if epoch in (0, 9, 19):
            print("GRU" if recurrent else "Current", epoch+1, loss_sum/valid.sum().item(), flush=True)
    return {k: v.tolist() for k, v in model.state_dict().items()}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--out", type=Path, default=Path("field-weights.js"))
    args = parser.parse_args()
    torch.set_num_threads(1)
    torch.use_deterministic_algorithms(True)
    data = examples(args.directory)
    _, y, mask = data
    weights = {"samples": int(mask.sum()), "clearings": int(y[mask].sum()),
               "current": fit(data, False), "recurrent": fit(data, True)}
    # Plain JSON on a single line so PyTorch can also read this offline
    # browser asset without evaluating code.
    raw = json.dumps(weights, allow_nan=False, separators=(',', ':'))
    args.out.write_text("'use strict'\nconst FieldWeights="+raw+"\nif(typeof module!=='undefined')module.exports=FieldWeights\n")


if __name__ == '__main__':
    main()
