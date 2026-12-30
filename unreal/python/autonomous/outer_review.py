"""Review paired extrapolation screens without promoting or fitting any controller."""
import argparse
import json
import math
from pathlib import Path
from .general_report import compare


def required(paired, effect=.10):
    """Conservative upper bound on family variance from pilot disagreement."""
    n = paired['families']
    d = paired['discordance']
    z = 1.96
    upper = (d + z*z/(2*n) + z*math.sqrt(d*(1-d)/n + z*z/(4*n*n))) / (1 + z*z/n)
    return 8 * math.ceil((z + .842)**2 * upper / (8 * effect**2))


def review(fast, slow, confirm, masked, stress, regression, secondary=None):
    reports = [fast, slow, confirm, masked, stress, regression]
    expected = ['dev', 'dev', 'confirm', 'confirm', 'stress', 'regression']
    issues = []
    if [r['design']['panel'] for r in reports] != expected:
        raise ValueError('Unexpected panel order')
    if len({r['design']['manifest'] for r in reports}) != 1:
        raise ValueError('Mixed manifests')
    if any(not r['replayed'] for r in reports):
        issues.append('Incomplete replay')
    if any(r['design']['masks'] != [0] for r in (fast, slow, confirm, stress, regression)):
        raise ValueError('Unexpected mask assignment')
    if masked['design']['masks'] != [8, 10, 12] or masked['design']['group'] != 'slow':
        raise ValueError('Expected the three assigned slow masks')
    sizes = {}
    for band, pilot, arm in [('fast', fast, 'fast'), ('slow', slow, 'adaptive')]:
        group = band + '/moving'
        sizes[band] = required(pilot['stats'][group][arm]['paired'])
        pair = confirm['stats'][group]['adaptive']['paired']
        if pair['families'] < sizes[band]:
            issues.append(band + ' confirmation below pilot sizing')
        if pair['degenerate'] or pair['difference'] < .10 or pair['ci95'][0] <= 0:
            issues.append(band + ' gain not established')
    if confirm['design']['paths'] != 'all':
        issues.append('Missing confirmation axes')
    gap = masked['stats']['long_mask']
    if (gap['adaptive']['paired']['ci95'][0] <= 0
            or min(gap[a]['full_mask'] for a in ('reference','adaptive')) == 0):
        issues.append('Long-gap benefit not demonstrated')
    for band in range(4):
        pair = regression['stats']['band/' + str(band)]['adaptive']['paired']
        if pair['degenerate'] or pair['ci95'][0] < -.05:
            issues.append(f'Regression band {band} cannot exclude a loss above 5 points')
    original = {}
    if secondary:
        d = secondary['design']
        if (not secondary['replayed'] or list(d['arms']) != ['baseline']
                or any(d[k] != regression['design'][k] for k in
                       ('panel','manifest','paths','masks','limit','group'))):
            raise ValueError('Unmatched secondary regression panel')
    if secondary or 'baseline' in regression['design']['arms']:
        rows = regression['rows'] + (secondary['rows'] if secondary else [])
        for period in {r['period'] for r in rows}:
            block = [r for r in rows if r['period']==period]
            original[period] = compare(block,'adaptive','baseline')
    else:
        issues.append('Secondary baseline missing from regression')
    for label, report in zip(('confirmation', 'masks', 'stress', 'regression'), reports[2:]):
        if report['control']['adaptive']['p95_ms'] >= 50:
            issues.append(label + ' p95 at least 50 ms')
        for key in ('fast/moving', 'slow/moving', 'fast/fixed', 'slow/fixed', 'control'):
            block = report['stats'].get(key)
            if not block:
                continue
            for field in ('timeouts', 'overrides'):
                if block['adaptive'][field] > block['reference'][field]:
                    issues.append(f'{label} {key} increased {field}')
    return dict(manifest=fast['design']['manifest'], families_per_band=sizes,
                secondary_by_period=original, criteria_met=not issues, issues=issues)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('fast','slow','confirm','masked','stress','regression'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--secondary', type=Path)
    args = parser.parse_args()
    reports = [json.loads((folder/'scores.json').read_text()) for folder in vars(args).values() if folder]
    print(json.dumps(review(*reports), indent=2))
