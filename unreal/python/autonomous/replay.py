"""Reproduce independent decisions from saved eyes, body readings and measured poses."""
import argparse
import json
from pathlib import Path
from time import perf_counter

import numpy as np
import torch

from .benchmark import fingerprint, timings
from .live import trial_limit, load_bundle, make_world
from .policy import load_student
from .runtime import Body, Independent
from .sequences import read


def recordings(root):
    path = root / 'swims.pt'
    if fingerprint(path) != read(root / 'report.json')['sha256']:
        raise ValueError('The saved independent swims have changed')
    return torch.load(path, map_location='cpu', weights_only=True)


def replay(bundle, student, root, steering=None, folded=False, timing=None, masked=False,
           pursuit=None, prior=False, spin_arm=None, adapter=None, reader=None, spin=None):
    """Replay direct or visual control. A changed command invalidates later comparisons."""
    torch.set_num_threads(1)
    spec = read(root / 'experiment.json')
    if (folded or timing) and not steering:
        raise ValueError('Folded or timed replay requires a steering checkpoint')
    if masked and not timing:
        raise ValueError('Masked replay requires the timing checkpoint')
    if reader and (not pursuit or spin_arm or masked):
        raise ValueError('Surface replay requires ordinary pursuit and unmasked observations')
    if prior and not pursuit:
        raise ValueError('A timing comparison requires the shared pursuit checkpoint')
    arm = 'folded' if folded else 'visual' if steering else 'direct'
    if timing:
        arm = 'masked' if masked else 'timed'
    if pursuit:
        if not timing or masked:
            raise ValueError('Pursuit replay requires timing and the original paint observations')
        arm = 'prior' if prior else 'pursuit'
    if spin_arm:
        arm = spin_arm
    if spec['bundle'] != fingerprint(bundle) or spec['arms'][arm] != fingerprint(student):
        raise ValueError('Replay needs the original World, body and policy')
    visual = None
    if steering:
        from .steering import VisualSteering
        visual = VisualSteering(steering, student, folded=folded)
    if timing:
        from .paint import Pace
        from .timing import load_timing
        net_timing = load_timing(timing, visual)
    if pursuit:
        from .pursuit import load_pursuit, Motion
        lead = load_pursuit(pursuit, visual)
    reader_net = None
    if reader:
        from .surface_reader import load_reader
        reader_net = load_reader(reader, visual)
    spin_net = None
    if spin:
        if reader_net is None:
            raise ValueError('Rotation replay requires the surface reader')
        from .ring_spin import load_spin
        spin_net = load_spin(spin, reader_net)
    frozen = load_bundle(bundle)
    world = make_world(frozen)
    body = Body(frozen['paths'])
    net = load_student(student, frozen['world'], frozen['vision'])
    results = []
    for e in recordings(root):
        if e['arm'] != arm:
            continue
        if visual and (e['steering_sha256'] != visual.sha256 or e['folded'] != folded):
            raise ValueError('Replay needs the original visual steering head and folding setting')
        pace = None
        if timing:
            if e['timing_sha256'] != net_timing.sha256:
                raise ValueError('Replay needs the original timing model')
            if e.get('reader_sha256') != getattr(reader_net, 'sha256', None):
                raise ValueError('Replay needs the recorded surface reader')
            pace = Pace(net_timing, visual.sight, blind=masked, track=e.get('track', False),
                        reader=reader_net, ring_drive=e.get('ring_drive', False),
                        paint_frames=e.get('paint_frames'))
            if 'adaptation' in e:
                from .adaptation import Correction
                config = e['adaptation']
                if 'outer' in e and arm=='reference' and not e['task'].get('mask_s'):
                    # Verify unmasked controls with the original policy, bypassing
                    # all experimental arrival calculations and instrumentation.
                    from .general_control import General
                    pace.correction = General(net_timing,'combined',adapter)
                elif 'outer' in e:
                    from .phase_guard import control
                    pace.correction = control(net_timing,arm,adapter,e['task'].get('mask_s',0))
                    pace.correction.mask.channel=e['task'].get('mask_channel','paint')
                elif 'general' in e:
                    from .general_control import General
                    pace.correction = General(net_timing,arm,adapter)
                else:
                    pace.correction = Correction(net_timing, config['online'], adapter)
                if pace.correction.sha256 != config['adapter']:
                    raise ValueError('Replay requires the recorded adapter')
        motion = None
        if pursuit:
            if e['pursuit_sha256'] != lead.sha256:
                raise ValueError('Replay needs the original pursuit model')
            from .phase_guard import motion as motion_type
            if e.get('spin_sha256') != getattr(spin_net, 'sha256', None):
                raise ValueError('Replay needs the original ring rotation model')
            options = dict(perspective=e.get('perspective', False),
                           forward_range=e.get('forward_range', False))
            if spin_net is not None:
                options['spin'] = spin_net
            motion = motion_type(arm)(lead, **options)
        fish = Independent(world, net, body, trial_limit(e['task']), e['task']['painted'], steering=visual,
                           timing=pace, motion=motion)
        eyes = np.load(e['source'], mmap_mode='c')
        elapsed = []
        decisions = []
        for i, sensors in enumerate(e['sensors'][:-1].numpy()):
            pose = e['x'][i, 79:81].tolist()
            image = eyes[i].copy()
            start = perf_counter()
            decisions.append(fish.step(image, sensors, pose))
            elapsed.append((perf_counter() - start) * 1000)
        # Compare the inputs too. A saturated speed command can look
        # identical even after a change in preprocessing or memory.
        for name, reference in [('x', e['x']), ('executed', torch.cat((e['applied'], e['sent']), -1))]:
            actual = torch.stack([d[name] for d in decisions])
            torch.testing.assert_close(actual, reference, rtol=0, atol=0)
        torch.testing.assert_close(torch.tensor([d['proposed'] for d in decisions]), e['proposed'])
        if pursuit:
            if spin_net is not None:
                predicted = torch.tensor(motion.ring_track.log, dtype=torch.float32)
                torch.testing.assert_close(predicted, e['orbit'], rtol=0, atol=0)
            torch.testing.assert_close(torch.stack([d['motion'] for d in decisions]), e['motion'],
                                       rtol=0, atol=0)
        if timing:
            if reader_net is not None:
                observed = torch.tensor(pace.surface.rows, dtype=torch.float32)
                torch.testing.assert_close(observed, e['surface'], rtol=0, atol=0)
            torch.testing.assert_close(torch.stack([d['timing'] for d in decisions]), e['timing'],
                                       rtol=0, atol=0)
        if visual:
            torch.testing.assert_close(torch.stack([d['sight'] for d in decisions]), e['sight'],
                                       rtol=0, atol=0)
        results.append(dict(seed=e['seed'], timings=timings(elapsed), changed=0))
    if not results:
        raise ValueError('No recordings for ' + arm)
    (root / (arm + '_replay.json')).write_text(json.dumps(results, indent=2))
    print('Exact matches', sum(r['timings']['ticks'] for r in results), 'ticks')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('bundle', 'student', 'root'):
        parser.add_argument(arg, type=Path)
    parser.add_argument('--steering', type=Path)
    parser.add_argument('--folded', action='store_true')
    parser.add_argument('--timing', type=Path)
    parser.add_argument('--masked', action='store_true')
    parser.add_argument('--pursuit', type=Path)
    parser.add_argument('--reader', type=Path)
    parser.add_argument('--spin', type=Path)
    parser.add_argument('--spin-arm', choices=['frozen', 'online', 'saved', 'both'])
    parser.add_argument('--adapter', type=Path)
    parser.add_argument('--prior', action='store_true', help='Replay the earlier clock with pursuit')
    replay(**vars(parser.parse_args()))
