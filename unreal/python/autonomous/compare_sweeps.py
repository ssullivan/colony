"""Compare timing forecasts on the same recorded observations for every model."""
import argparse
from pathlib import Path

import numpy as np
import torch

from propulsion_report import events
from .pursuit_trial import hidden_errors
from .replay import recordings
from .steering import VisualSteering
from .timing import PaintHistory, load_timing


@torch.inference_mode()
def compare(student, steering, panel, clocks, arm='pursuit'):
    # Changing speed in a live trial changes all subsequent images. This
    # check holds the images fixed so it isolates the forecast. The fish
    # never acts here, so we cannot infer a hit or miss from these scores.
    torch.set_num_threads(1)
    visual = VisualSteering(steering, student)
    models = [load_timing(path, visual) for path in clocks]
    if any(not model.stabilized for model in models):
        raise ValueError('These recordings require stabilized timing')
    state, *_ = events((panel / 'worker-8.log').read_text(errors='replace'))
    errors = []
    for episode in recordings(panel):
        if episode['arm'] != arm or episode['task']['lesson'] not in ('moving', 'varied'):
            continue
        if episode['steering_sha256'] != visual.sha256 or not episode.get('pursuit_sha256'):
            raise ValueError('Comparison needs matching eyes and pursuit observations')
        rows = episode['timing']
        # The live history reuses its storage. Save each view before
        # the next push, then forecast a whole swim in one batch.
        memory = PaintHistory()
        history = torch.stack([memory.push(row).clone() for row in rows[:, :3]])
        per_model = [hidden_errors(episode, state)]
        for model in models:
            forecast = model.predict(history.flatten(1))
            trial = dict(episode, timing=torch.cat((rows[:, :6], forecast), dim=1))
            per_model.append(hidden_errors(trial, state))
        errors.append(np.stack(per_model))
    if not errors or not any(batch.shape[1] for batch in errors):
        raise ValueError('No eligible hidden observations for this arm')
    values = np.concatenate(errors, axis=1)
    print('Hidden observations', values.shape[1])
    for name, error in zip(['recorded', *clocks], values.mean(1), strict=True):
        print(name, round(float(error), 6))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('student', 'steering', 'panel'):
        parser.add_argument(key, type=Path)
    parser.add_argument('clocks', type=Path, nargs='+')
    parser.add_argument('--arm', choices=('pursuit', 'prior'), default='pursuit')
    compare(**vars(parser.parse_args()))
