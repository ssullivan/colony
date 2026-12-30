"""Measure both paint readers on identical views before comparing live approaches."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from propulsion_report import events
from .paint import read_cap
from .replay import recordings
from .steering import VisualSteering
from .surface_reader import SurfaceTrack, load_reader
from .train_surface import views


def errors(rows):
    readings = np.asarray([e for e in rows if e is not None])
    return dict(frames=len(rows), accepted=len(readings), within_10=int((readings <= 10).sum()),
                over_30=int((readings > 30).sum()),
                median_deg=float(np.median(readings)) if len(readings) else None)


@torch.inference_mode()
def audit(student, steering, reader, panel, out):
    """The logged normals are only used for scoring after each prediction."""
    torch.set_num_threads(1)
    visual = VisualSteering(steering, student)
    net = load_reader(reader, visual)
    state, *_ = events((panel / 'worker-8.log').read_text(errors='replace'))
    results = {}
    for episode in recordings(panel):
        shape = episode['task']['lesson']
        if episode['arm'] != 'pursuit' or shape not in ('spiky', 'torus'):
            continue
        if 'surface' in episode:
            raise ValueError('Use the original cap-only recordings for this comparison')
        samples = results.setdefault(shape, dict(original=[], learned=[]))
        track = SurfaceTrack(net)
        for key, image, box, rotation in views(episode, visual):
            focal = visual.sight.focal
            old = read_cap(image.numpy(), box, focal, rotation, signed=True)
            track.observe(image, box, focal, rotation)
            for label, direction in [('original', old), ('learned', track.direction)]:
                error = None
                if direction is not None:
                    cosine = direction @ state[key][:3]
                    error = float(np.degrees(np.arccos(np.clip(cosine, -1., 1.))))
                samples[label].append(error)
    if not results:
        raise ValueError('No moving shape observations')
    summary = {shape: {key: errors(rows) for key, rows in group.items()}
               for shape, group in results.items()}
    print(summary)
    out.write_text(json.dumps(dict(panel=str(panel), reader=net.sha256, results=summary), indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ('student', 'steering', 'reader', 'panel', 'out'):
        parser.add_argument(argument, type=Path)
    audit(**vars(parser.parse_args()))
