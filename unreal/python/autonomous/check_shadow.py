"""Verify the actual online actor and critic against their offline training inputs."""
import argparse
import json
from pathlib import Path

import torch

from .benchmark import fingerprint
from .policy import bounded, load_student
from .sequences import episode, read, requests
from propulsion_report import score


@torch.inference_mode()
def check(root, weights):
    torch.set_num_threads(1)
    spec = read(root / 'experiment.json')
    if (spec.get('controller') != 'shadow' or not spec.get('experience') or 'replay_from' in spec
            or spec.get('student_sha256') != fingerprint(weights)):
        raise ValueError('Expected a live --experience shadow run with these student weights')
    net = load_student(weights, spec['hybrid_world'], spec['vision'])
    errors = []
    count = 0
    for trial in score(root)['trials']:
        data = episode(root, trial, spec['rotation_ticks'])
        rows = read(Path(data['source']))['diagnostic']
        live = requests(rows, 'probe')
        live_value = torch.tensor([row['decision']['success_probability'] for row in rows])
        movement, glide, value, _ = net(data['x'][None])
        # Batching can change the last few floating point bits. A different
        # glide bit would change propulsion, so require exact agreement there.
        expected = bounded(movement[0])
        torch.testing.assert_close(live[:, :3], expected, rtol=0., atol=1e-5)
        torch.testing.assert_close(live_value, value[0].sigmoid(), rtol=0., atol=1e-5)
        torch.testing.assert_close(live[:, 3].bool(), glide[0] >= 0)
        errors.append(float((live[:, :3] - expected).abs().max()))
        count += len(rows)
    result = dict(ticks=count, swims=len(errors), largest_command_error=max(errors),
                  glide_disagreements=0, checkpoint=spec['student_sha256'])
    (root / 'shadow_check.json').write_text(json.dumps(result, indent=2))
    print(result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('weights', type=Path)
    check(**vars(parser.parse_args()))
