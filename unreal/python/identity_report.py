"""Summarize paired landmark results and package an observation-only navigation checkpoint."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from identity_study import OUT, SEEDS, load, references, views
from train_recognition import infer
from reef_materials import CONDITIONS
from PIL import Image, ImageDraw, ImageFont


def examples(winner):
    x, y, _ = views('fresh')
    net, state = load(OUT/'best.pt')
    _, features = infer(net, x.flatten(0, 1))
    z = features.reshape(4, len(y), -1)
    refs = references(y, 1).flatten()
    query = torch.where((y[:, 0] < 5) & (y[:, 4] == 265))[0]
    scores = z[3, query] @ z[0, refs].T
    truth = y[query, 1, None] == y[refs, 1]
    best, second = scores.topk(2).values.T
    correct = truth.gather(1, scores.argmax(1)[:, None]).flatten()
    canvas = Image.new('RGB', (792, 866), '#081d27')
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype('segoeui.ttf', 17)
    bold = ImageFont.truetype('segoeuib.ttf', 19)
    draw.text((18, 16), f'{winner}    /    Fresh landmarks     •     normalized sensor crops', font=bold, fill='#82e7cd')
    for j, title in enumerate(['Stored view', 'Changed view', 'Closest rival']):
        draw.text((235+j*182, 60), title, font=font, fill='white')
    for row, (hit, side) in enumerate([(True, False), (False, False), (True, True), (False, True)]):
        choices = torch.where((correct == hit) & ((y[query, 2] >= 135) == side))[0]
        n = choices[(best-second)[choices].argmax()]
        ref = refs[truth[n].long().argmax()]
        rival = refs[scores[n].masked_fill(truth[n], -torch.inf).argmax()]
        top = 90+row*190
        decision = 'Accepted' if 2*best[n]-second[n] > state['identity_cutoff'] else 'Abstained'
        draw.text((18, top+30), 'Right first choice' if hit else 'Wrong first choice',
                  font=bold, fill='#99eddb' if hit else '#ffba87')
        draw.text((18, top+66), f'Yaw {y[query[n],2]:g}°    Tilt {y[query[n],3]:g}°\n{decision}', font=font, fill='white', spacing=8)
        for j, tile in enumerate([x[0, ref], x[3, query[n]], x[0, rival]]):
            im = Image.fromarray((tile[0]*42+128).clamp(0, 255).byte().numpy())
            canvas.paste(im.resize((172, 172)), (235+j*182, top))
    canvas.save(OUT/'examples.png')


def report():
    d = json.loads((OUT/'results.json').read_text())
    winner = d['winner']
    rows = ['# Landmark comparison', '', 'Fresh meshes, four specimens per known type. Each cell is top-1 percent from one near reference per identity. Rows are stored appearances and columns are later observations.', '']
    for panel in ('fresh', 'historical'):
        rows += ['## '+panel.title(), '']
        for name in ('A', winner):
            r = d['models'][name][panel]
            rows += ['### '+('Frozen v3' if name == 'A' else name), '',
                     '| Stored | '+' | '.join(CONDITIONS)+' |', '|---|---:|---:|---:|---:|']
            for label, values in zip(CONDITIONS, r['one']['matrix']):
                rows.append('| '+label+' | '+' | '.join(f'{100*v:.1f}' for v in values)+' |')
            rows += ['', f"Changed appearance {r['one']['changed']:.1%} with one view and {r['three']['changed']:.1%} with three. Background control {r['background']:.1%}.", '']
        a, b = [d['models'][m][panel]['one']['per_id'] for m in ('A', winner)]
        delta = np.array([b[k]-a[k] for k in sorted(a)]).reshape(5, 4)
        idx = np.random.default_rng(882).integers(4, size=(5000, 5, 4))
        lo, hi = np.percentile(delta[np.arange(5)[:,None], idx].mean((1,2))*100, [2.5, 97.5])
        rows += [f"Paired change {100*delta.mean():+.2f} percentage points. Geometry bootstrap 95% interval {lo:+.2f} to {hi:+.2f}.", '']
        for v in 'BCD':
            val = [100*d['models'][f'{v}-{s}'][panel]['one']['changed'] for s in SEEDS]
            rows.append(f"- {v} across seeds {np.mean(val):.1f}% (range {min(val):.1f}–{max(val):.1f}%)")
        rows += ['']
    (OUT/'comparison.md').write_text('\n'.join(rows), encoding='utf8')
    examples(winner)


def package(checkpoint):
    # Add only the frozen component. Training and navigation keep all legacy state.
    ck = torch.load(checkpoint, weights_only=True, map_location='cpu')
    if not (ck.get('odometry') and ck.get('motor_adaptation')):
        raise ValueError('Requires stereo odometry and adaptive motors')
    ck['reef'] = load(OUT/'best.pt')[1]
    target = OUT/'navigation-observer.pt'
    with target.open('xb') as f:
        torch.save(ck, f)
    restored = torch.load(target, weights_only=True, map_location='cpu')
    for key in ('world', 'reef'):
        lhs, rhs = ck[key], restored[key]
        if key == 'reef':
            lhs, rhs = lhs['state'], rhs['state']
        assert all(torch.equal(v, rhs[k]) for k, v in lhs.items())


if __name__ == '__main__':
    torch.set_num_threads(2)
    parser = argparse.ArgumentParser()
    parser.add_argument('--package', type=Path)
    args = parser.parse_args()
    report()
    if args.package:
        package(args.package)
