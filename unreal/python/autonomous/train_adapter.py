"""Fit a bounded residual adapter offline, weighting each swim equally."""
import argparse
import json
from pathlib import Path

import numpy as np
from course_hold import InertialTrack
from .adaptation import Arc, BINS, DELAYS, LIMIT, TIME, facing, features, warp
from .benchmark import fingerprint
from .policy import DT
from .replay import recordings
from .spin_trial import CLOCK, GROUPS


def observations(e):
    track = InertialTrack()
    for row, sensors in zip(e['timing'].numpy(), e['sensors'].numpy()):
        track.update(sensors)
        yield row[6:], row[:3], track.R[0, 0]


def examples(e):
    rows = list(observations(e))
    y = [facing(sample, forward) for _, sample, forward in rows]
    last = -1000
    arc = Arc()
    for i, (curve, _, _) in enumerate(rows):
        estimate = arc.update(i, y[i])
        if y[i] is not None:
            last = i
        if (i - last) * DT >= 3:
            continue
        for delay, k in zip(DELAYS, BINS):
            if i + delay < len(y) and y[i + delay] is not None:
                yield curve, k, y[i + delay], estimate


def fit(swims):
    # Linearize alignment(t + shift + stretch*t) at the frozen curve.
    # Each swim contributes equal mass regardless of visibility or length.
    width = 2 * len(features(TIME))
    lhs, rhs = .025 * np.eye(width), np.zeros(width)
    for swim in swims:
        for curve, k, y, *_ in swim:
            slope = (curve[k+1] - curve[k-1]) / (TIME[k+1] - TIME[k-1])
            x = slope * np.outer([1., TIME[k]], features(curve)).ravel()
            lhs += np.outer(x, x) / len(swim)
            rhs += x * (y - curve[k]) / len(swim)
    return np.linalg.solve(lhs, rhs).reshape(2, -1)


def fit_blend(swims, weights):
    xy = xx = 0.
    for swim in swims:
        for curve, k, y, arc in swim:
            if arc is not None:
                base = warp(curve, np.clip(weights @ features(curve), -LIMIT, LIMIT))[k]
                delta = (arc[0][k] - base) * arc[1]
                xy += delta * (y-base) / len(swim)
                xx += delta**2 / len(swim)
    return float(np.clip(xy / (xx + .01), 0., 1.))


def validate(swims, weights, blend=0.):
    scores = []
    for swim in swims:
        pairs = []
        for curve, k, y, *extra in swim:
            params = np.clip(weights @ features(curve), -LIMIT, LIMIT)
            pred = warp(curve, params)[k]
            if extra and extra[0] is not None:
                candidate, confidence = extra[0]
                pred += blend * confidence * (candidate[k]-pred)
            pairs.append([abs(curve[k]-y), abs(pred-y)])
        scores.append(np.mean(pairs, axis=0))
    baseline, saved = np.mean(scores, axis=0)
    return dict(frozen_mae=float(baseline), saved_mae=float(saved), swims=len(scores))


def train(roots, out):
    parent = fingerprint(CLOCK)
    data = {}
    used = set()
    for root in roots:
        for e in recordings(root):
            if e['arm'] != 'frozen':
                continue
            task = e['task']
            if (task.get('split') != 'train' or e['timing_sha256'] != parent
                    or e['family'] in used or e['family'] % 3 != 0
                    or set(task['spin'][:2]).intersection(GROUPS['transfer'])):
                raise ValueError('Expected unique training families with the original clock')
            used.add(e['family'])
            samples = list(examples(e))
            if samples:
                data[e['family']] = samples
    if len(data) < 4:
        raise ValueError('Need at least four training swims with delayed observations')
    valid = sorted(data)[::5]
    training = sorted(set(data) - set(valid))
    weights = fit([data[k] for k in training])
    blend = fit_blend([data[k] for k in training], weights)
    score = validate([data[k] for k in valid], weights, blend)
    payload = dict(schema=1, parent=parent, split='train', training=training, validation=valid,
                   metrics=score, weights=weights.tolist(), arc_blend=blend, excluded_no_pairs=sorted(used-set(data)),
                   sources={str(p): fingerprint(p / 'swims.pt') for p in roots})
    with out.open('x') as f:
        json.dump(payload, f, indent=2)
    print(score, 'training swims', len(training), 'no pairs', len(used)-len(data))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('roots', nargs='+', type=Path)
    train(**vars(parser.parse_args()))
