"""Collect fresh independent swims. Assign outcomes only after Unreal closes its log."""
import argparse
import json
from pathlib import Path
import random
import sys
from time import perf_counter

import numpy as np
import torch

from actuation_study import worker, verify
from check_targets import panel
from projection import Vision
from propulsion_report import events, surface
from rotation_panel import MOVING, VARIED, WATERS, check_motion
from score_tracker import first_touches, impact_log
import spiky

from .benchmark import ROOT, code_version, fingerprint, timings
from .policy import DT, load_student
from .runtime import Body, Independent, make_world
from .sequences import exclusions, family, read

# 16.75 seconds at 20 Hz. A deadline always ends the episode even when a
# policy was still waiting for the paint to come around.
LIMIT = 335


def trial_limit(task):
    """Use the original deadline unless an explicit shared long panel is locked."""
    ticks=task.get('limit_ticks',LIMIT)
    minimum=1 if task.get('launcher') else LIMIT
    if type(ticks) is not int or not minimum<=ticks<=2000:
        raise ValueError('Invalid trial horizon')
    return ticks


def export(source, teacher_run, out):
    """One offline extraction. Deployment opens only World and the three motor files."""
    spec = read(teacher_run / 'experiment.json')
    arm = read(teacher_run / 'manifest.json')['arms']['B']
    if fingerprint(source) != spec['hybrid_world'] or arm['sha256'] != spec['hybrid_world']:
        raise ValueError('Wrong hybrid World')
    ck = torch.load(source, map_location='cpu', weights_only=True)
    if ck['vision'] != spec['vision'] or ck['vision']['encoder'] != 'matched' or ck['passes'] != arm['passes']:
        raise ValueError('Unsupported encoder configuration')
    runs = ROOT / 'python/runs'
    paths = dict(body=ck['body'], surge=str(runs / 'surge-1/latest.pt'), course=str(runs / 'course-2/latest.pt'))
    # Lead injects a track maintained by the teacher. Exclude that branch
    # from the saved weights as well as from the live sensor layout.
    weights = {k: v for k, v in ck['world'].items() if not k.startswith('lead.')}
    with out.open('xb') as stream:
        torch.save(dict(schema=1, world=spec['hybrid_world'], weights=weights,
                        vision=ck['vision'], passes=ck['passes'], horizon=arm['horizon'],
                        paths=paths, hashes={k: spec[k] for k in paths}), stream)


def load_bundle(path):
    bundle = torch.load(path, map_location='cpu', weights_only=True)
    if bundle['schema'] != 1 or any(fingerprint(p) != bundle['hashes'][k] for k, p in bundle['paths'].items()):
        raise ValueError('Incompatible World or motor checkpoint')
    return bundle


# In the first lesson contact anywhere on a fixed sphere counts. Keep the
# same rendered object when switching to paint. The task cue changes the
# definition of success without giving the student a steering instruction.
LESSONS = ('stationary', 'crossing', 'occluded', 'fixed', 'moving', 'reef')


def schedule(first, lessons, repeats=1, local=ROOT / 'Local'):
    rng = random.Random(first)
    blocked = set(map(family, exclusions(local, set())))
    tasks = []
    for rep in range(repeats):
        for i, lesson in enumerate(lessons):
            while True:
                seed = rng.randrange(100000, 2000000000)
                if family(seed) not in blocked and (seed >> 6) % 5 != 0:
                    break
            blocked.add(family(seed))
            index = (first + i + rep) % 4
            water = WATERS[(first // 4 + rep + i // 4) % 4]
            mode = 'spin' + str(index)
            if lesson in ('crossing', 'occluded'):
                mode = 'crossings'
            if lesson in ('moving', 'reef'):
                mode = (VARIED if water != WATERS[0] else MOVING)[index]
            tasks.append(dict(seed=seed, mode=mode, shape=193 if 'Ring' in mode else 0,
                              water=water, lesson=lesson, painted=lesson in ('fixed', 'moving', 'reef'),
                              blackout=[rng.randrange(35, 70), rng.randrange(5, 25)]
                              if lesson == 'occluded' else [0, 0]))
    return tasks


def collect(env, world, body, student, task, options):
    limit = trial_limit(task)
    env.setup(task['mode'], task['water'], spin=task.get('spin'))
    env.panel = panel(4, 0, task['shape'])
    obs, info = env.reset(seed=task['seed'])
    if task.get('mask_s'):
        from .outer_control import PaintMask
        options['timing'].correction.mask = PaintMask(task['mask_s'],task.get('mask_channel','paint'))
    fish = Independent(world, student, body, limit, task['painted'], **options)
    initial_correction = getattr(fish.timing,'correction',None)
    rows = []
    start, duration = task['blackout']
    # A brief high-contrast decoy tests whether a false visual cue leaves
    # the fish steering at empty water after the true scene returns. Build
    # the mask once, outside the measured decision loop.
    if task.get('decoy'):
        y, x = np.ogrid[:256, :256]
        spot = (x - 148) ** 2 + (y - 112) ** 2 <= 8 ** 2
    images = np.empty((limit + 1, 2, 256, 256), dtype=np.uint8)
    for tick in range(limit):
        ready = perf_counter()
        images[tick] = obs['eyes']
        if (start <= tick < start + duration or
                (task.get('mask_channel')=='image' and task.get('mask_s') and fish.timing.correction.mask.remaining)):
            images[tick].fill(0)
        elif task.get('decoy') and start - 10 <= tick < start:
            images[tick, :, spot] = 255
        row = fish.step(images[tick], obs['sensors'], env.eye_pose)
        row['ack'] = env.frame_ack
        env.aim = row['aim']
        env.sway = float(row['executed'][-1])
        motors = row['executed'][4:8].numpy()
        issued = perf_counter()
        obs, _, _, _, info = env.step(motors)
        row.update(control_ms=1000 * (issued - ready), cycle_ms=1000 * (perf_counter() - ready))
        rows.append(row)
        # Never use the bridge's distance threshold to stand in for contact.
        # The scorer checks this counter against physical collision events.
        if info['hits']:
            break
    n = len(rows)
    images[n] = obs['eyes']
    x = torch.stack([r['x'] for r in rows])
    executed = torch.stack([r['executed'] for r in rows])
    sensors = torch.cat((x[:, 64:79], torch.tensor(obs['sensors'])[None]))
    result = dict(task=task, seed=task['seed'], family=family(task['seed']), x=x,
                  sensors=sensors, actuator_after=sensors[1:, 11:15], applied=executed[:, :4],
                  sent=executed[:, 4:], settings=env.settings, final_pose=env.eye_pose,
                  visible=torch.tensor([not start <= i < start + duration for i in range(n)]))
    for key in ('ack', 'proposed', 'forced', 'aim', 'control_ms', 'actor_ms', 'cycle_ms'):
        result[key] = torch.tensor([r[key] for r in rows])
    result['value'] = torch.stack([r['value'] for r in rows])
    if rows[0]['timing'] is not None:
        result['timing'] = torch.stack([r['timing'] for r in rows])
        result['timing_sha256'] = fish.timing.model.sha256
        if vars(fish.timing).get('recurrent') is not None:
            result['recurrent_sha256'] = fish.timing.recurrent.net.sha256
            approach = fish.timing.recurrent.approach
            if approach is not None:
                result['clock_sha256'] = approach.sha256
                if approach.response is not None:
                    result['response_sha256'] = approach.response_sha256
                if approach.risk is not None:
                    result['risk_sha256'] = approach.risk_sha256
                result['clock_event'] = approach.event
            result['mentor'] = torch.stack([r['mentor'] for r in rows])
            result['learner'] = torch.stack([r['learner'] for r in rows])
            result['use_learner'] = torch.tensor([r['use_learner'] for r in rows])
        # On recognizing a torus the tracker discards its solid-shape
        # correction. Preserve only the prefix that actually ran.
        if fish.timing.correction is None and hasattr(initial_correction,'variant'):
            result['early_outer'] = initial_correction.trace
            result['early_general'] = initial_correction.diagnostics
        if getattr(fish.timing,'facet_sha256',None):
            result['facet_sha256'] = fish.timing.facet_sha256
        if getattr(fish.timing,'polar_sha256',None):
            result['polar_sha256'] = fish.timing.polar_sha256
        if getattr(fish.timing,'speed_model',None) is not None:
            result['speed_sha256'] = fish.timing.speed_model.sha256
        if getattr(fish.timing,'landing_model',None) is not None:
            result['landing_sha256'] = fish.timing.landing_model.sha256
        if getattr(fish.timing,'flight_model',None) is not None:
            result['flight_sha256'] = fish.timing.flight_model.sha256
        outline = getattr(getattr(fish.timing,'hull_plan',None),'outline',None)
        window_policy = getattr(getattr(fish.timing,'hull_plan',None),'policy',None)
        if window_policy is not None:
            result['window_sha256'] = window_policy.sha256
        ranker = getattr(getattr(fish.timing,'hull_plan',None),'ranker',None)
        if ranker is not None:
            result['pose_sha256'] = ranker.sha256
        if getattr(outline,'correction',None) is not None:
            result['edge_sha256'] = outline.correction.sha256
            if getattr(outline,'blind_model',None) is not None:
                result['blind_sha256'] = outline.blind_model.sha256
            if getattr(outline,'range_model',None) is not None:
                result['range_sha256'] = outline.range_model.sha256
        if getattr(fish.timing,'crossing_model',None) is not None:
            result['crossing_sha256'] = fish.timing.crossing_model.sha256
        if getattr(fish.timing,'error_model',None) is not None:
            result['error_sha256'] = fish.timing.error_model.sha256
        result['track'] = fish.timing.track
        result['detections'] = fish.timing.detections
        if fish.timing.surface is not None:
            result['surface'] = torch.tensor(fish.timing.surface.rows, dtype=torch.float32)
            result['reader_sha256'] = fish.timing.surface.reader.sha256
            result['ring_drive'] = fish.timing.ring_drive
            plans = getattr(getattr(fish.timing,'hull_plan',None),'ring_log',[])
            if fish.timing.ring_drive and any(plans):
                result['ring_plan'] = plans
            result['paint_frames'] = fish.timing.surface.paint_frames
        if fish.timing.correction is not None:
            correction = fish.timing.correction
            result['adaptation'] = dict(online=correction.online, adapter=correction.sha256,
                                        trace=correction.log)
            if getattr(correction,'arm',None):
                result['general'] = correction.diagnostics
            if hasattr(correction,'variant'):
                result['outer'] = correction.trace
    if rows[0]['motion'] is not None:
        if getattr(fish.motion, 'ring_track', None) is not None:
            track = fish.motion.ring_track
            result['orbit'] = torch.tensor(track.log, dtype=torch.float32)
            result['spin_sha256'] = track.spin.model.sha256
        result['motion'] = torch.stack([r['motion'] for r in rows])
        result['pursuit_sha256'] = fish.motion.model.sha256
        result['perspective'] = fish.motion.perspective
        result['forward_range'] = fish.motion.forward_range
    if rows[0]['sight'] is not None:
        result['sight'] = torch.stack([r['sight'] for r in rows])
        result['steering_sha256'] = fish.steering.sha256
        result['folded'] = fish.steering.folded
    if rows[0]['sample'] is not None:
        result['sample'] = torch.stack([r['sample'] for r in rows])
    return result, images[:n+1]


def worker_rate(tasks):
    rates = {t.get('worker_hz',60) for t in tasks}
    if len(rates)!=1 or not rates.issubset({60,120}):
        raise ValueError('Expected one supported worker rate per panel')
    return rates.pop()


def check_fine_spin(text, episodes):
    if 'COLONY_LOCKSTEP_HZ 120' not in text:
        raise ValueError('Unverified FineSpin worker')
    frames = {}
    for line in text.splitlines():
        if 'PATCH_FRAME ' in line:
            key,stamp,*_ = line.split('PATCH_FRAME ')[1].split()
            frames[int(key)] = float(stamp)
    for episode in episodes:
        times = [frames.get(int(k),np.nan) for k in episode['ack']]
        if not np.isfinite(times).all() or not np.allclose(np.diff(times),DT,rtol=0,atol=1e-4):
            raise ValueError('Expected 20 Hz FineSpin exposures')


def score(out, episodes, slot=8):
    text = verify(out, [s for e in episodes for s in e['settings']],slot)
    rate = worker_rate(e['task'] for e in episodes)
    if rate==120:
        check_fine_spin(text,episodes)
    state, patches, labels, _ = events(text)
    spikes = spiky.contacts(text) if 'PATCH_SPIKE ' in text else {}
    solids = spiky.contacts(text,'PATCH_SOLID ') if 'PATCH_SOLID ' in text else {}
    if any(e['task']['shape'] in (*spiky.SOLIDS,spiky.CODE) or e['task'].get('lesson')=='torus' for e in episodes):
        # Older workers accepted arbitrary layout codes but always
        # rendered a sphere. Require independent evidence of mesh choice.
        meshes = [line.split('PATCH_MESH ')[1].split() for line in text.splitlines()
                  if 'PATCH_MESH ' in line]
        codes = {0: 194, 193: 195, spiky.CODE: spiky.CODE, **{c:c for c in spiky.SOLIDS}}
        expected = [[str(e['task']['seed']), str(codes[e['task']['shape']])] for e in episodes]
        if meshes != expected:
            raise ValueError('Wrong target mesh. Rebuild the school worker with build-school.ps1')
    touches = first_touches(text)
    impacts = impact_log(out)
    paths = [line.split('MULTI_PATH ')[1].split() for line in text.splitlines() if 'MULTI_PATH ' in line]
    layouts = [line.split('MULTI_LAYOUT ')[1].split() for line in text.splitlines() if 'MULTI_LAYOUT ' in line]
    for e, path, layout in zip(episodes, paths, layouts, strict=True):
        task = e['task']
        cutoff = e.get('paint_frames')
        if cutoff is not None and e['surface'][cutoff:, 1:].any():
            raise ValueError('Paint readings leaked past the requested cutoff')
        if (path != [str(task['seed']), task['mode']] or int(layout[0]) != task['seed']
                or int(layout[-1]) != task['shape']):
            raise ValueError('Worker changed target or path')
        keys = e['ack'].tolist()
        last = keys[-1]
        if any(k in touches or k in impacts for k in keys[:-1]) or not np.all(np.diff(keys) == 2):
            raise ValueError('Missed first physical contact or dropped exposure')
        if task['mode'] in (*MOVING, *VARIED) or task.get('spin'):
            normals = np.stack([state[k][:3] for k in keys])
            np.testing.assert_allclose([state[k][3] for k in keys], np.pi / 7, atol=1e-6)
            # OPEN_LABEL is only written in open water. In a reef, still
            # require the recorded shape, path and first-contact geometry.
            if keys[0] in labels:
                positions = np.stack([labels[k][3:] for k in keys])
                check_motion(task['seed'], task['mode'], task['shape'], positions, normals, task.get('spin'))
        obstacle = any(kind == 'obstacle' for _, kind in impacts.get(last, []))
        touched = last in touches
        if not touched and not obstacle and len(keys) != trial_limit(task):
            raise ValueError('Premature end without physical contact')
        success = touched and not obstacle
        if success and task['painted']:
            np.testing.assert_allclose(state[last][3], np.pi / 7, atol=1e-6)
            if task['shape'] == spiky.CODE and last not in spikes:
                raise ValueError('Missing contact on the spiky mesh')
            solid=(task['shape'],solids.get(last)) if task['shape'] in spiky.SOLIDS else None
            contact = surface(patches[last], state[last][3], task['shape'] == 193,
                              spike_local=spikes.get(last),solid=solid)
            e['impact_radius_cm'] = contact['impact_radius_cm']
            e['error_deg'] = contact['error_deg']
            success = bool(contact['marked'])
        e['terminal'] = ('obstacle' if obstacle else 'timeout' if not touched else 'miss' if not success
                         else 'paint' if task['painted'] else 'contact')
        e['reward'] = torch.zeros(len(keys))
        e['reward'][-1] = success


def run(bundle_file, out, tasks, arms, reef=False,slot=8):
    """arms maps names to (checkpoint, options factory). Rebuild memory for every trial."""
    torch.set_num_threads(1)
    before = perf_counter()
    bundle = load_bundle(bundle_file)
    world = make_world(bundle)
    body = Body(bundle['paths'])
    students = {k: load_student(path, bundle['world'], bundle['vision']) for k, (path, _) in arms.items()}
    out = out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    hashes = {k: fingerprint(path) for k, (path, _) in arms.items()}
    fine_spin = worker_rate(tasks)==120
    project = 'FineSpin' if fine_spin else 'SchoolV2'
    spec = dict(schema=1, bundle=fingerprint(bundle_file), arms=hashes, reef=reef,slot=slot,
                tasks=[[t['seed'], t] for t in tasks], code=code_version(), threads=torch.get_num_threads(),
                torch=str(torch.__version__), world=bundle['world'], vision=bundle['vision'],
                python=sys.version, command=sys.argv, numpy=np.__version__,
                worker=fingerprint(ROOT / 'Local'/project/'Binaries/Win64/UnrealEditor-Colony.dll'))
    (out / 'experiment.json').write_text(json.dumps(spec, indent=2))
    episodes = []
    with worker(out, Vision(**bundle['vision']), reef=reef,slot=slot,fine_spin=fine_spin) as env:
        spec['startup_s'] = perf_counter() - before
        for i, task in enumerate(tasks):
            for name in (list(arms) if i % 2 == 0 else list(reversed(arms))):
                student = students[name]
                options = arms[name][1](world, student)
                data, images = collect(env, world, body, student, task, options)
                suffix = '-'+task['mode'] if 'band' in task else ''
                if task.get('shape_panel'):
                    suffix += '-'+str(task['shape'])
                if task.get('mask_s'):
                    suffix += '-mask'+str(task['mask_s'])
                data.update(arm=name, policy=hashes[name], source=str(out / f"{task['seed']}{suffix}-{name}.npy"))
                np.save(data['source'], images)
                episodes.append(data)
                print(name, task['lesson'], task['mode'], len(data['x']), flush=True)
    try:
        score(out, episodes,slot)
    except ValueError:
        # Keep sensor and action history for diagnosing a rejected contact.
        # Never give it a score report or a replayable panel checksum.
        torch.save(episodes, out / 'rejected-episodes.pt')
        raise
    torch.save(episodes, out / 'swims.pt')
    report = []
    for e in episodes:
        report.append(dict(task=e['task'], arm=e['arm'], terminal=e['terminal'],
                           error_deg=e.get('error_deg'),
                           impact_radius_cm=e.get('impact_radius_cm'),
                           hits=int(e['reward'][-1]), overrides=int(e['forced'].sum()),
                           forecast=float(e['value'][0]), teacher_calls=0,
                           steps_per_second=1000 / float(e['cycle_ms'].mean()),
                           motor_effort=float(e['sent'].square().sum() * DT),
                           mean_speed_request=float(e['applied'][:, 2].mean()),
                           control=timings(e['control_ms']), actor=timings(e['actor_ms']),
                           cycle=timings(e['cycle_ms'], control=False)))
    (out / 'report.json').write_text(json.dumps(dict(swims=report, startup_s=spec['startup_s'],
                                                     sha256=fingerprint(out / 'swims.pt')), indent=2))
    return episodes


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('teacher_run', type=Path)
    parser.add_argument('out', type=Path)
    export(**vars(parser.parse_args()))
