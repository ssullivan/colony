"""Summarize the raw rows, keeping the sea as the unit of uncertainty."""
from pathlib import Path
from collections import defaultdict
from statistics import mean, stdev
from math import sqrt
import json

root = Path(__file__).parent


def groups(file, count):
    data = defaultdict(dict)
    for line in (root / file).read_text().splitlines():
        row = json.loads(line)
        group = data[row['name']]
        assert row['id'] not in group
        group[row['id']] = row
    assert all(sorted(g) == list(range(1, count + 1)) for g in data.values())
    return data


def total(group, key):
    return sum(r[key] for r in group.values())


def paired(a, b, key, base=None):
    def value(r):
        return 100 * r[key] / r[base] if base else r[key]
    differences = [value(a[i]) - value(b[i]) for i in a]
    n = len(differences)
    margin = {24: 2.069, 48: 2.012}[n] * stdev(differences) / sqrt(n)
    x = mean(differences)
    return f'{x:+.2f} [{x-margin:+.2f}, {x+margin:+.2f}]'


course = groups('course.jsonl', 24)
control = course['direct-12']
print('mode | visible | approaches | shell | tracked/hidden | jaw | bearing | paired approach pp | paired tracked pp')
for mode, g in course.items():
    assert all(r['opportunities'] == control[i]['opportunities'] for i, r in g.items())
    n = total(g, 'opportunities')
    print(mode, n, total(g, 'approach'), total(g, 'wrong'), f"{total(g,'tracked')}/{total(g,'covered')}",
          total(g, 'contacts'), round(total(g, 'angle')/n, 1), paired(g, control, 'approach', 'opportunities'),
          paired(g, control, 'tracked', 'covered'), sep=' | ')

print('mode | 8-bit % | rounded % | paired pp | lost | distinct')
for mode, g in groups('contrast.jsonl', 24).items():
    coarse = {i: dict(r, correct8=r['correct4']) for i, r in g.items()}
    print(mode, *(round(100*total(g, k)/total(g, 'tests'), 2) for k in ('correct8','correct4')),
          paired(g, coarse, 'correct8', 'tests'), total(g, 'lost'), total(g, 'distinct'), sep=' | ')

speed = json.loads((root / 'speed.json').read_text())
for mode in sorted(set(r['mode'] for r in speed)):
    print(mode, *(round(mean(r[k] for r in speed if r['mode']==mode), 3) for k in ('ms','encode','bytes')))

ocean = groups('ocean.jsonl', 48)
print('mode | survivors | bites | aversive | digested | births | mature | paired survival pp | paired aversive per sea')
for mode, g in ocean.items():
    print(mode, *(total(g, k) for k in ['alive','bites','harmful','meals','born','mature']),
          paired(g, ocean['direct-12'], 'alive', 'founders'), paired(g, ocean['direct-12'], 'harmful'), sep=' | ')
