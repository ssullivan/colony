"""Compare stereo history lengths on previously recorded cube approaches."""
import argparse
from pathlib import Path

import numpy as np

from .hull_audit import events, worker_log
from .hull_native import Native
from .hull_plan import compete
from .hull_report import search_inputs
from .hull_rollout import STEP
from .hull_windows import reference
from .outer_audit import write
from .replay import recordings
from .window_policy import WindowPolicy


def compare(panel, backend, policy):
    states, _, labels, _ = events(worker_log(panel))
    for e in recordings(panel):
        if e['arm'] != 'hull_windows' or e['window_sha256'] != policy.sha256:
            raise ValueError('Expected matching window policy recordings')
        if e['seed'] % (61 << 22) in policy.families:
            raise ValueError('Training start')
        i, = [j for j, row in enumerate(e['outer']) if 'hull_plan' in row]
        measured = reference(e, i, labels, states)
        times = np.arange(10, 56) / 10.
        center, cube = measured(times)
        for extended in (False, True):
            args, track = search_inputs(e, i, True, extended=extended, min_rate=0.)
            if track is None:
                raise ValueError(f"Missing visual fit for {e['seed']}")
            estimate, rotation = track.predict(times)
            mm = 1000 * np.linalg.norm(estimate-center, axis=1)
            cosine = (cube[:, :, 0]*rotation[:, :, 0]).sum(1)
            degrees = np.degrees(np.arccos(cosine.clip(-1, 1)))
            cmd, final = list(compete(*args, backend=backend, track=track, policy=policy))[-1]
            if not extended:
                sent = e['sent'][i:].numpy()
                np.testing.assert_allclose(cmd[:len(sent)], sent, atol=1.e-6, rtol=0)
            R, v, w, m, origin = args[0]
            path, poses = backend.rollout(R, v, w, m, cmd[None], origin)
            target, orient = measured(np.arange(path.shape[1])*STEP)
            tick, error, _ = backend.contact(path, poses, target, orient, edges=True)
            elapsed = (tick[0]+1)*STEP if tick[0]>=0 else None
            yield dict(seed=e['seed'], period=e['task']['spin'][0], history_s=7 if extended else 4.2,
                       center_mm=mm.mean(), paint_deg=degrees.mean(), planned_deg=final['angle'],
                       simulated_deg=error[0], simulated_s=elapsed,
                       hit=int(tick[0]>=0 and error[0]<=180/7),
                       extrapolated_s=max(0., elapsed-.05*(len(e['ack'])-i-1)) if elapsed else None)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('panels', nargs='+', type=Path)
    args = parser.parse_args()
    if args.out.exists():
        raise FileExistsError(args.out)
    engine, model = Native(), WindowPolicy()
    write(args.out, [row for p in args.panels for row in compare(p, engine, model)])
