"""Reproducible Phase 0 recordings, fixed-input comparisons and live timings.

Only the offline scorer reads worker labels. Replay can establish identical
commands, but cannot tell us whether a different command would have succeeded.
"""
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys

import numpy as np
import torch

import control_fast
from control_budget import control_timing

ROOT = Path(__file__).resolve().parents[2]


def fingerprint(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def code_version():
    # HEAD alone misses the new, uncommitted controller. Include local Python
    # files even when the run came from a source tree without Git metadata.
    files = sorted((ROOT / 'python').glob('*.py')) + sorted(Path(__file__).parent.glob('*.py'))
    hashes = {str(p.relative_to(ROOT)): fingerprint(p) for p in files}
    try:
        git = ['git', '-c', 'safe.directory=' + ROOT.as_posix()]
        revision = subprocess.check_output([*git, 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
        changes = subprocess.check_output([*git, 'status', '--short'], cwd=ROOT, text=True).splitlines()
    except (OSError, subprocess.CalledProcessError):
        revision, changes = None, None
    return dict(revision=revision, changes=changes, python_sha256=hashes)


def timings(values, *, control=True):
    values = np.asarray(values)
    median, p99 = np.percentile(values, [50, 99])
    # The 85 ms limit applies to decisions. Waiting for the simulator to
    # render the next image affects throughput but is outside that budget.
    stats = control_timing(values) if control else dict(p95_ms=float(np.percentile(values, 95)))
    return dict(**stats, ticks=len(values), median_ms=float(median),
                p99_ms=float(p99), worst_ms=float(values.max()),
                over_50_pct=float(100 * np.mean(values > 50)))


def compare_frames(expected, actual):
    """Find the first divergence and count changed ticks, including before escape."""
    if not expected or len(expected) != len(actual):
        raise ValueError('Replay length differs from the recording or is empty')
    fields = ('ack', 'command', 'speed', 'glide', 'escape', 'action', 'fin')
    audited = 'decision' in expected[0]
    count = 0
    first = None
    for tick, (before, after) in enumerate(zip(expected, actual)):
        changed = [key for key in fields if before[key] != after[key]]
        if audited:
            for key in ('before_escape', 'applied', 'gaze_deg', 'escape_phase', 'owners'):
                if before['decision'][key] != after['decision'][key]:
                    changed.append(key)
        if changed:
            count += 1
            if first is None:
                first = dict(tick=tick, ack=before['ack'], fields=changed)
    return dict(ticks=len(actual), changed_ticks=count, first_difference=first,
                gaze_and_pre_override_checked=audited)


class TrialAudit:
    """Collect run metadata outside the control loop and score only after the worker exits."""

    def __init__(self, out, spec, checkpoint):
        self.out = out
        self.spec = spec
        self.source = Path(spec['replay_from']) if 'replay_from' in spec else None
        self.comparisons = {}
        self.optics = {}
        self.arms = {}
        self.check_parity = False
        binaries = [control_fast.KERNELS, ROOT / 'Local/SchoolV2/Binaries/Win64/UnrealEditor-Colony.dll']
        weights = {key: dict(path=str(checkpoint[key]), sha256=fingerprint(checkpoint[key]))
                   for key in ('body', 'nav', 'route_weights') if checkpoint.get(key)}
        self.manifest = dict(
            schema=1, controller=spec['controller'], student_sha256=spec.get('student_sha256'),
            probe=None if spec['controller']=='teacher' or spec.get('student_file') else 'WorldProbe-v1',
            replay_from=spec.get('replay_from'), command=sys.argv, code=code_version(),
            python=sys.version, torch=str(torch.__version__), numpy=np.__version__,
            cpu=platform.processor(), threads=torch.get_num_threads(), fast=control_fast.settings(),
            binaries={p.name: fingerprint(p) for p in binaries if p.is_file()},
            ue_root=os.getenv('UE_ROOT', 'D:/UE_5.8'), external_weights=weights,
            experiment_sha256=fingerprint(out / 'experiment.json'), vision=spec['vision'],
            tick_ms=50, arms=self.arms)
        if self.source:
            self._validate_source()
        self._save()

    def _save(self):
        (self.out / 'manifest.json').write_text(json.dumps(self.manifest, indent=2))

    def register(self, arm, model, hybrid, boundary, experiment):
        if arm in self.arms:
            return
        key = 'hybrid_world' if hybrid else 'boundary_world' if boundary else 'source'
        self.arms[arm] = dict(world=key, sha256=self.spec[key], horizon=model.horizon,
                              passes=model.passes, lead=model.lead is not None,
                              surge=experiment['policy'] is not None, planning=experiment['planning'])
        self._save()

    def _validate_source(self):
        experiment = self.source / 'experiment.json'
        source = json.loads(experiment.read_text())
        if 'replay_from' in source:
            raise ValueError('Replay needs the original live recording')
        if 'controller' in source:
            recorded = json.loads((self.source / 'manifest.json').read_text())
            if recorded['schema'] != self.manifest['schema']:
                raise ValueError('Unsupported recording version')
            if recorded['experiment_sha256'] != fingerprint(experiment):
                raise ValueError('The recorded experiment settings have changed')
            # A file can move without changing the weights it contains.
            for name, weight in recorded['external_weights'].items():
                if weight['sha256'] != self.manifest['external_weights'][name]['sha256']:
                    raise ValueError('Different external checkpoint: ' + name)
        # Convert tuples to JSON arrays before comparing the two schedules.
        current = json.loads(json.dumps(self.spec))
        ignored = {'controller', 'replay_from', 'control_priority', 'slot', 'budget_ms'}
        # A different shadow is precisely what replay tests. Only the
        # weights of a policy that actually commands the fish must match.
        ignored.add('student_file')
        if 'student' not in (current['controller'], source.get('controller')):
            ignored.add('student_sha256')
        changed = [k for k in (source.keys() | current.keys()) - ignored if source.get(k) != current.get(k)]
        if changed:
            raise ValueError('Different replay setup: ' + ', '.join(sorted(changed)))
        self.check_parity = (source.get('controller') == 'student') == (current['controller'] == 'student')
        for line in (self.source / 'swims.jsonl').read_text().splitlines():
            record = json.loads(line)
            if 'optics' in record:
                self.optics[record['seed'], record['arm']] = tuple(record['optics'])

    def recording(self, seed, arm):
        from control_replay import Recording
        path = self.source / f'{seed}-{arm}.json'
        if not path.with_suffix('.npy').is_file():
            raise ValueError(f'Missing stereo frames for {path.stem}. Record a live teacher run first.')
        env = Recording(path)
        if env.data['seed'] != seed:
            raise ValueError('Wrong swim seed in replay')
        if (seed, arm) in self.optics:
            env.optics = self.optics[seed, arm]
        else:
            # Older trials saved calibration as degrees and centimeters.
            v = self.spec['vision']
            env.optics = tuple(map(float, np.float32([v['fov'], v['baseline_cm']/100, v['toe']])))
        return env

    def compare(self, env, trace):
        actual = json.loads(trace.read_text())['diagnostic']
        comparison = compare_frames(env.rows, actual)
        self.comparisons[trace.stem] = comparison
        print(trace.stem, comparison, flush=True)

    def finish(self):
        changed = 0
        if self.source:
            changed = sum(r['changed_ticks'] for r in self.comparisons.values())
            result = dict(parity_required=self.check_parity, changed_ticks=changed, swims=self.comparisons)
            (self.out / 'replay.json').write_text(json.dumps(result, indent=2))
            trials = [dict(seed=t[0], arm=arm) for i,t in enumerate(self.spec['tasks'])
                      for arm in self.spec['order'][i % len(self.spec['order'])]]
        else:
            from propulsion_report import score
            trials = score(self.out)['trials']
        summary = summarize(self.out, trials, live=not self.source)
        if self.spec.get('transfer') and not self.source:
            for result in summary.values():
                result['transfer'] = self.spec['transfer']
                # Keep assisted scores separate from independent runs.
                result['unassisted_successes'] = 0
                for case in result['swims']:
                    case['unassisted_success'] = 0
        (self.out / 'benchmark.json').write_text(json.dumps(summary, indent=2, allow_nan=False))
        if self.check_parity and changed:
            raise ValueError('Replay commands changed. See replay.json for the first divergence.')


def summarize(root, trials, live):
    """Score through first contact. Also time the full loop, including post-touch ticks."""
    results = {}
    full_seconds = {}
    if live:
        for line in (root / 'swims.jsonl').read_text().splitlines():
            swim = json.loads(line)
            full_seconds[swim['seed'], swim['arm']] = swim['elapsed_s']
    for arm in sorted({t['arm'] for t in trials}):
        control, cycle, probe, cases = [], [], [], []
        seconds = 0.
        for trial in trials:
            if trial['arm'] != arm:
                continue
            seed = trial['seed']
            rows = json.loads((root / f'{seed}-{arm}.json').read_text())['diagnostic']
            cycle.extend(r['cycle_ms'] for r in rows)
            if live:
                seconds += full_seconds[seed, arm]
            if trial.get('first_s') is not None:
                rows = rows[:round(trial['first_s'] / .05)]
            overrides = sum(r['escape'] for r in rows)
            case = dict(seed=seed, overrides=overrides, first_tick_ms=rows[0]['control_ms'],
                        control=timings([r['control_ms'] for r in rows]))
            if live:
                success = trial.get('marked', trial.get('timed', trial['touched']))
                case.update(success=success, unassisted_success=int(success and not overrides))
            cases.append(case)
            control.extend(r['control_ms'] for r in rows)
            probe.extend(r['decision']['probe_ms'] for r in rows)
        result = dict(control=timings(control), full_cycle=timings(cycle, control=False),
                      probe_p95_ms=float(np.percentile(probe, 95)), swims=cases)
        if live:
            result.update(ticks_per_second=len(cycle) / seconds,
                          successes=sum(c['success'] for c in cases),
                          unassisted_successes=sum(c['unassisted_success'] for c in cases))
        results[arm] = result
    return results
