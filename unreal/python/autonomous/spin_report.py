"""Score first contact and full-cycle alignment after the worker has closed."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path

import numpy as np
from propulsion_report import events
from .adaptation import BINS, DELAYS, SECONDS, facing
from .benchmark import timings
from .policy import DT
from .replay import recordings
from .train_adapter import observations


def mean(values):
    values = [v for v in values if v is not None]
    return float(np.mean(values)) if values else None


def recovery(errors, seen, at):
    # Four consecutive one-second forecasts within 0.2 alignment units.
    # Report the time of the last prediction, not its future label.
    start = round(at / DT) - 1
    first = next((i for i in range(start, len(seen)) if seen[i]), None)
    recovered = next((i for i in range(start+3, len(errors)) if max(errors[i-3:i+1]) <= .2), None)
    after = next((i for i in range(first+3, len(errors)) if max(errors[i-3:i+1]) <= .2), None) if first is not None else None
    return dict(from_change=None if recovered is None else (recovered-start)*DT,
                from_sighting=None if after is None else (after-first)*DT,
                no_sighting=first is None)


def measure(e, state):
    task = e['task']
    truth = np.array([-state[k][0] for k in e['ack'].tolist()])
    seen = np.array([facing(sample, forward) is not None for _, sample, forward in observations(e)])
    times = np.flatnonzero(seen)
    gap = int(np.diff(np.r_[-1, times, len(seen)]).max()-1)
    forecast = e['timing'][:, 6:].numpy()
    errors = {str(s): abs(forecast[:-d, k]-truth[d:]) for s, d, k in zip(SECONDS, DELAYS, BINS)}
    a, b, at = task['spin']
    row = dict(seed=e['seed'], family=e['family'], arm=e['arm'], lesson=task['lesson'],
               group=task['group'], period=str(a) if a == b else f'{a}->{b}',
               hit=int(e['terminal']=='paint'), timeout=int(e['terminal']=='timeout'),
               contact_deg=e.get('error_deg'), arrival_s=len(seen)*DT if 'error_deg' in e else None,
               overrides=int(e['forced'].sum()), usable=int(seen.sum()), coverage=float(seen.mean()),
               longest_gap_s=gap*DT, initial_1s_mae=mean(errors['1.0'][:10]),
               **{f'mae_{s}s': mean(err) for s, err in errors.items()})
    if a != b:
        row['recovery'] = recovery(errors['1.0'], seen, at)
    return row


def paired(rows, a, b):
    by_arm = {name: {r['family']: r['hit'] for r in rows if r['arm'] == name} for name in (a,b)}
    if any(len(by_arm[name]) != sum(r['arm']==name for r in rows) for name in (a,b)):
        raise ValueError('Duplicate family in paired comparison')
    if by_arm[a].keys() != by_arm[b].keys() or not by_arm[a]:
        raise ValueError('Incomplete paired comparison')
    delta = np.array([by_arm[b][k]-v for k,v in by_arm[a].items()])
    # One case per family. Resample the three possible paired differences.
    counts = np.bincount(delta+1, minlength=3)
    boot = np.random.default_rng(902).multinomial(len(delta), counts/len(delta), size=10000)
    interval = np.quantile((boot[:,2]-boot[:,0])/len(delta), [.025,.975])
    return dict(n=len(delta), difference=float(delta.mean()), ci95=interval.tolist(),
                degenerate=bool(np.ptp(delta)==0),
                disagreement=float(np.mean(delta != 0)), wins=int(counts[2]), losses=int(counts[0]))


def decision(results, control, split):
    """Never promote from a development sample or a constant bootstrap."""
    verdict = {}
    for arm in ('online', 'saved', 'both'):
        if arm not in control:
            continue
        reasons = []
        if split != 'final':
            reasons.append('Not a final panel')
        if control[arm]['p95_ms'] >= 50:
            reasons.append('Control latency')
        for lesson in ('fixed', 'moving'):
            for group in ('unfamiliar', 'familiar'):
                stats = results.get(lesson+'/'+group, {})
                label = lesson+'/'+group
                comparison = stats.get(arm+'-frozen')
                if not comparison or comparison['degenerate']:
                    reasons.append(label+' needs more evidence')
                elif group == 'familiar' and comparison['ci95'][0] < -.05:
                    reasons.append(label+' regression risk')
                elif group == 'unfamiliar' and (comparison['difference'] < .1 or comparison['ci95'][0] <= 0):
                    reasons.append(label+' insufficient improvement')
                if arm == 'both' and group == 'unfamiliar':
                    retention = stats.get('both-online')
                    if not retention or retention['degenerate'] or retention['ci95'][0] <= 0:
                        reasons.append(label+' retention uncertain')
        verdict[arm] = reasons
    return verdict


def size_panel(results, arm):
    """Approximate paired sample size with a conservative disagreement estimate.

    Require eight pilot pairs per period. Use a Wilson upper bound for
    discordance so a small all-tie pilot never yields a zero sample size.
    """
    from .spin_trial import GROUPS
    design = {}
    for lesson in ('fixed', 'moving'):
        for group, effect in [('unfamiliar', .10), ('familiar', .05)]:
            key = lesson+'/'+group
            pair = results.get(key, {}).get(arm+'-frozen')
            periods = GROUPS[group]
            if not pair or any(results.get(lesson+'/'+str(p), {}).get(arm, {}).get('n',0) < 8
                               for p in periods):
                continue
            n, p = pair['n'], pair['disagreement']
            z = 1.96
            upper = (p + z*z/(2*n) + z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))) / (1+z*z/n)
            # 80% power at the target effect under a normal approximation.
            total = (z+.842)**2 * upper / effect**2
            design[key] = dict(repeats_per_period=8*math.ceil(total/(8*len(periods))),
                               pilot_pairs=n, disagreement_upper=upper)
    return design


def summarize(rows):
    result = {}
    for name in sorted({r['arm'] for r in rows}):
        arm = [r for r in rows if r['arm'] == name]
        stats = dict(n=len(arm), **{key: sum(r[key] for r in arm) for key in ('hit','timeout','overrides')})
        for key in ('contact_deg','arrival_s','coverage','longest_gap_s','initial_1s_mae',
                    'mae_0.5s','mae_1.0s','mae_2.0s'):
            stats[key] = mean([r[key] for r in arm])
        if 'recovery' in arm[0]:
            for key in ('from_change','from_sighting'):
                times = [r['recovery'][key] for r in arm]
                stats[key] = dict(seconds=mean(times), censored=times.count(None))
        result[name] = stats
    for a,b in [('frozen','online'), ('frozen','saved'), ('frozen','both'), ('online','both')]:
        if a in result and b in result:
            result[f'{b}-{a}'] = paired(rows,a,b)
    return result


def report(root):
    episodes = recordings(root)
    state = events((root/'worker-8.log').read_text(errors='replace'))[0]
    rows = [measure(e, state) for e in episodes]
    groups = defaultdict(list)
    for r in rows:
        for key in ('group', 'period'):
            groups[r['lesson']+'/'+r[key]].append(r)
    results = {k: summarize(v) for k,v in groups.items()}
    control = {name: timings(np.concatenate([e['control_ms'].numpy() for e in episodes if e['arm']==name]))
               for name in sorted({r['arm'] for r in rows})}
    hashes = {key: sorted({e[key] for e in episodes}) for key in
              ('timing_sha256','pursuit_sha256','steering_sha256','policy')}
    hashes['adapters'] = sorted({e['adaptation']['adapter'] for e in episodes
                                 if e.get('adaptation', {}).get('adapter')})
    split = episodes[0]['task']['split']
    data = dict(architecture='stabilized direct', hashes=hashes, control=control, results=results, swims=rows,
                split=split, release_blockers=decision(results, control, split))
    if split == 'dev':
        data['suggested_sizes'] = {arm:size_panel(results, arm) for arm in control if arm != 'frozen'}
    (root/'spin.json').write_text(json.dumps(data, indent=2, allow_nan=False))
    for key, result in results.items():
        print(key, {name: f"{r['hit']}/{r['n']}" for name,r in result.items() if 'hit' in r})
    return data


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--replay', action='store_true')
    parser.add_argument('--adapter', type=Path)
    args = parser.parse_args()
    data = report(args.root)
    if args.replay:
        from .replay import replay
        from .spin_trial import WORLD, STUDENT, TURN, CLOCK, LEAD
        for arm in data['control']:
            replay(WORLD, STUDENT, args.root, steering=TURN, timing=CLOCK, pursuit=LEAD,
                   spin_arm=arm, adapter=args.adapter if arm in ('saved','both') else None)
