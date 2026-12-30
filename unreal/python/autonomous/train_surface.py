"""Learn to distinguish a painted tube from a painted cap using saved eyes."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch.nn import functional as F

from course_hold import InertialTrack
from propulsion_report import events
from .paint import Pace
from .policy import DT
from .replay import recordings
from .steering import VisualSteering
from .surface_reader import SMOOTH, SPIKY, TORUS, SurfaceReader, basis, crop


@torch.inference_mode()
def views(episode, visual):
    """Reconstruct accepted outlines once for both readers."""
    if episode['steering_sha256'] != visual.sha256:
        raise ValueError('The recording must use these same eyes')
    images = np.load(episode['source'], mmap_mode='c')
    track = InertialTrack()
    # Reuse the live outline tracker. Feeding it the previous recorded
    # range avoids rerunning World and the motor controller for training.
    pace = Pace(None, visual.sight, track=True)
    timing = episode['timing'].numpy()
    for i, key in enumerate(episode['ack'].tolist()):
        track.update(episode['sensors'][i].numpy())
        if i:
            pace.gap = max(0., float(timing[i - 1, 3]) - DT * float(timing[i, 4]))
        rectified = visual.sight.rectify(torch.as_tensor(images[i])[None])
        image = rectified[0, 0]
        pace.box, _ = pace.locate(rectified, episode['x'][i, 79:81], image.numpy())
        if pace.box is not None:
            yield key, image, pace.box, track.R


@torch.inference_mode()
def examples(panel, visual):
    """Recover crops from sensors and pixels. Only training sees the true direction."""
    state, *_ = events((panel / 'worker-8.log').read_text(errors='replace'))
    for episode in recordings(panel):
        if episode['arm'] != 'pursuit':
            continue
        task = episode['task']
        shape = {'spiky': SPIKY, 'torus': TORUS}.get(task['lesson'], SMOOTH)
        for key, image, box, rotation in views(episode, visual):
            axes = basis(box, visual.sight.focal, rotation)
            target = axes.T @ state[key][:3]
            yield crop(image, box), shape, target, episode['family']


def collect(student, steering, panels, cache):
    if cache.exists():
        raise FileExistsError(cache)
    torch.set_num_threads(1)
    visual = VisualSteering(steering, student)
    rows = [row for panel in panels for row in examples(panel, visual)]
    if not rows:
        raise ValueError('No pursuit frames with a measurable outline')
    images, shapes, directions, families = zip(*rows)
    torch.save(dict(steering=visual.sha256, images=torch.stack(images),
                    shapes=torch.tensor(shapes), families=torch.tensor(families),
                    directions=torch.tensor(np.array(directions), dtype=torch.float32),
                    sources=[str(p) for p in panels]), cache)
    print(len(rows), 'measured outlines')


def augment(images, normals):
    """Randomly rotate the pixels AND the answer about the line of sight.

    An upright camera sees positive up as decreasing row number, so we
    reverse the sign of the vertical axis when converting to image axes.
    Sampling a rotated image also requires the inverse rotation. The two
    sign changes cancel, leaving the same matrix for both operations.
    """
    angle = torch.rand(len(images)) * (2 * torch.pi)
    c, s = angle.cos(), angle.sin()
    turn = torch.stack((c, -s, s, c), 1).view(-1, 2, 2)
    transform = F.pad(turn, (0, 1))
    grid = F.affine_grid(transform, images[:, None].shape, align_corners=False)
    pixels = F.grid_sample(images[:, None], grid, padding_mode='border', align_corners=False)
    xy = (turn @ normals[:, 1:, None]).squeeze(-1)
    return pixels[:, 0], torch.cat((normals[:, :1], xy), 1)


def targets(shapes, normals):
    # A sphere hides paint on its back. On the ring the paint runs
    # around the tube and is visible even at a sideways orientation.
    tube = shapes == TORUS
    visible = tube | (normals[:, 0] > .60)
    direction = normals.clone()
    direction[tube, 0] = 0.
    return visible, F.normalize(direction, dim=1)


@torch.no_grad()
def evaluate(model, images, shapes, normals):
    classes, scores, vector = model(images)
    visible, direction = targets(shapes, normals)
    predicted = scores[:, 0].sigmoid() > .75
    dot = (F.normalize(vector, dim=1) * direction).sum(1)
    report = {}
    for label, name in enumerate(('smooth', 'spiky', 'torus')):
        rows = shapes == label
        detected = rows & predicted & visible
        angles = dot[detected].clamp(-1, 1).acos().rad2deg()
        report[name] = dict(frames=int(rows.sum()), correct=int((classes.argmax(1)[rows] == label).sum()),
                            visible=int((visible & rows).sum()), accepted=int(detected.sum()),
                            hidden_accepted=int((rows & predicted & ~visible).sum()),
                            median_deg=float(angles.median()) if len(angles) else None,
                            within_10=int((angles <= 10.).sum()))
    return report


def train(cache, out, steps=2000, seed=171):
    if out.exists():
        raise FileExistsError(out)
    if steps < 1:
        raise ValueError('Training needs at least one update')
    torch.set_num_threads(1)
    torch.manual_seed(seed)
    data = torch.load(cache, map_location='cpu', weights_only=True)
    x, y, n = (data[key] for key in ('images', 'shapes', 'directions'))
    # Adjacent frames of the same sweep are nearly identical. Reserve
    # entire paths across all three shapes before selecting any frames.
    families = data['families']
    moving = families[y == TORUS].unique()
    if len(moving) < 4 or set(y.tolist()) != {SMOOTH, SPIKY, TORUS}:
        raise ValueError('Need all three shapes and at least four moving families')
    reserved = moving[torch.randperm(len(moving))[:len(moving) // 4]]
    valid = torch.isin(families, reserved)
    train_rows = torch.where(~valid)[0]
    model = SurfaceReader()
    optimizer = torch.optim.AdamW(model.parameters(), lr=.002)
    for step in range(steps):
        idx = train_rows[torch.randint(len(train_rows), (256,))]
        images, normals = augment(x[idx], n[idx])
        visible, target = targets(y[idx], normals)
        classes, confidence, vector = model(images)
        # Shape and visibility are classification tasks. Direction is a
        # continuous target whose component errors are usually much
        # smaller. Weight it enough to reward precise angles after the
        # network has already learned to distinguish the shapes.
        loss = F.cross_entropy(classes, y[idx])
        loss += F.binary_cross_entropy_with_logits(confidence[:, 0], visible.float())
        # A hidden mark teaches visibility alone. Its direction cannot be
        # read from this image, even if the worker knows where it is.
        if visible.any():
            loss += 8 * F.mse_loss(vector[visible], target[visible])
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        optimizer.step()
        if step == steps * 4 // 5:
            optimizer.param_groups[0]['lr'] *= .2
    report = dict(seed=seed, steps=steps, reserved=reserved.tolist(), sources=data['sources'],
                  validation=evaluate(model, x[valid], y[valid], n[valid]))
    out.mkdir(parents=True, exist_ok=False)
    torch.save(dict(schema=1, weights=model.state_dict(), steering=data['steering'],
                    training=report), out / 'reader.pt')
    (out / 'report.json').write_text(json.dumps(report, indent=2))
    print(report)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(required=True)
    prepare = sub.add_parser('collect')
    prepare.add_argument('student', type=Path)
    prepare.add_argument('steering', type=Path)
    prepare.add_argument('cache', type=Path)
    prepare.add_argument('panels', type=Path, nargs='+')
    prepare.set_defaults(command=collect)
    fit = sub.add_parser('train')
    fit.add_argument('cache', type=Path)
    fit.add_argument('out', type=Path)
    fit.add_argument('--steps', type=int, default=2000)
    fit.add_argument('--seed', type=int, default=171)
    fit.set_defaults(command=train)
    args = vars(parser.parse_args())
    command = args.pop('command')
    command(**args)
