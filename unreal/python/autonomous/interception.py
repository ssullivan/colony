"""Default controller for first contact with painted, rotating spheres."""
from .live import load_bundle
from .runtime import Body, Independent, make_world
from .policy import load_student
from .outer_split import MOTION
from .spin_trial import CLOCK, TURN, STUDENT, WORLD, LEAD, VisualSteering, load_timing, load_pursuit, Pace
from . import phase_guard


def options(visual, clock, lead, name='intercept', path=MOTION):
    """Fresh optical memory, speed controller and pursuit state per approach."""
    timing = Pace(clock, visual.sight, track=True)
    timing.correction = phase_guard.control(clock, name, path)
    return dict(steering=visual, timing=timing, motion=phase_guard.motion(name)(lead))


class Interceptor:
    """Share frozen networks across swims. No target metadata enters the policy."""
    def __init__(self):
        bundle = load_bundle(WORLD)
        self.world = make_world(bundle)
        self.paths = bundle['paths']
        self.student = load_student(STUDENT, bundle['world'], bundle['vision'])
        self.visual = VisualSteering(TURN, STUDENT)
        self.clock = load_timing(CLOCK, self.visual)
        self.lead = load_pursuit(LEAD, self.visual)

    def new_swim(self, limit_ticks=1355):
        if type(limit_ticks) is not int or limit_ticks < 1:
            raise ValueError('Expected a positive tick budget')
        return Independent(self.world, self.student, Body(self.paths), limit_ticks, True,
                           **options(self.visual, self.clock, self.lead))


def verify(root):
    """Check the reusable API against the commands of a full recorded panel."""
    import numpy as np
    import torch
    from .live import trial_limit
    from .replay import recordings
    torch.set_num_threads(1)
    pilot = Interceptor()
    count = ticks = 0
    with torch.inference_mode():
        for e in recordings(root):
            if e['arm'] != 'intercept':
                continue
            fish = pilot.new_swim(trial_limit(e['task']))
            eyes = np.load(e['source'], mmap_mode='c')
            decisions = []
            for i, sensors in enumerate(e['sensors'][:-1].numpy()):
                step = fish.step(eyes[i].copy(), sensors, e['x'][i, 79:81].tolist())
                decisions.append(step['executed'])
            expected = torch.cat((e['applied'], e['sent']), -1)
            torch.testing.assert_close(torch.stack(decisions), expected, rtol=0, atol=0)
            count += 1
            ticks += len(decisions)
    if count == 0:
        raise ValueError('No intercept swims in this panel')
    print(f'Exact commands on {count} swims and {ticks} decisions')


if __name__ == '__main__':
    import argparse
    from pathlib import Path
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('panel', type=Path)
    verify(parser.parse_args().panel)
