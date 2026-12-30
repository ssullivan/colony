"""Make a self-contained review of the final three seconds of each live swim."""
import argparse
import csv
from html import escape
import json
from pathlib import Path

NAMES = dict(spinTilt='Fixed',varSpinH='Horizontal',varSpinV='Vertical',varSpinD='Diagonal',
             spinH='Horizontal',spinV='Vertical')
LABELS = dict(baseline='Previous', combined='Combined', original='Original', rotation='Rotation memory',
              motion='Motion only', broad='Broader training', retained='Calibrated')


def chart(rows, field, title, low, high, color):
    def x(r):
        return 45+(3-float(r['remaining_s']))*140
    def y(v):
        return 111-(v-low)*96/(high-low)
    parts=[f'<svg viewBox="0 0 480 140" role="img" aria-label="{title}"><title>{title}</title>']
    for v in (low,(low+high)/2,high):
        parts.append(f'<path d="M45 {y(v)}h420" stroke="#d3dfdf"/><text x="37" y="{y(v)+4}" text-anchor="end">{v:g}</text>')
    for i in range(4):
        parts.append(f'<text x="{45+140*i}" y="133" text-anchor="middle">{i-3}s</text>')
    points=[]
    for r in rows:
        if not r[field]:
            continue
        v=float(r[field])
        label=f"{float(r['remaining_s']):.2f}s before end · {v:.3f}"
        points.append(f'{x(r):.1f},{y(v):.1f}')
        if field=='alignment_error' or r['visible']=='1':
            parts.append(f'<circle cx="{x(r)}" cy="{y(v)}" r="3" fill="{color}"><title>{label}</title></circle>')
    if points:
        parts.append(f'<polyline fill="none" stroke="{color}" stroke-width="2.2" points="{" ".join(points)}"/>')
    else:
        parts.append('<text x="245" y="55" text-anchor="middle">No contact</text>')
    return '<h4>'+title+'</h4>'+''.join(parts)+'</svg>'


def generate(root):
    data=json.loads((root/'general.json').read_text())
    with (root/'approach.csv').open(newline='') as f:
        frames=list(csv.DictReader(f))
    arms=list(data['control'])
    cases={}
    for r in data['swims']:
        cases.setdefault((r['seed'],r['mode']),{})[r['arm']]=r
    html=['''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Colony · First contact</title><style>
body{font:16px/1.5 system-ui;color:#102f39;background:#f1f6f5;margin:0 auto;padding:4vw;max-width:1180px}
h1{font-size:clamp(32px,5vw,56px);letter-spacing:-.045em;margin:10px 0}p{max-width:75ch}
small{font-weight:650;letter-spacing:.08em;text-transform:uppercase;color:#49626c}
header,article,summary{display:flex;flex-wrap:wrap;gap:12px;align-items:baseline}
header{margin:30px 0}header div{background:white;padding:16px 22px;border-radius:12px;flex:1}
strong{display:block;font-size:30px;line-height:1.25}
details{margin:10px 0;border-radius:12px;background:white;overflow:hidden}
summary{padding:15px 20px;cursor:pointer;list-style:none}summary:hover{background:#e5eeed}
summary:before{content:"+"}details[open] summary:before{content:"−"}
b{margin-right:auto}span{padding:4px 9px;border-radius:6px;font-size:14px;background:#faede4;color:#863e19}
.hit{background:#d5f3e8;color:#075e49}section{flex:1;min-width:min(340px,100%);padding:0 18px 15px;box-sizing:border-box}
text{font:12px system-ui;fill:#49626c}svg{width:100%}h4{margin:14px 0 3px;font-size:14px}
</style><small>Colony / Rotation study</small><h1>First contact</h1>
<p>Each row compares controllers on the same target. A hit requires first contact within 25.71° of the mark by 16.75 seconds. Timeouts count as misses.</p><header>''']
    for a in arms:
        hits=sum(c[a]['hit'] for c in cases.values())
        html.append(f'<div>{LABELS[a]}<strong>{hits} / {len(cases)}</strong>painted hits</div>')
    html.append('</header><p>Open a row to compare the final three seconds of each swim. Dots on the speed trace show visible paint. The second trace shows how accurately the fish predicted alignment at contact. Lower error is better.</p>')
    for index,((seed,mode),case) in enumerate(cases.items()):
        title=escape(str(case[arms[0]]['period']))
        html.append(f'<details {"open" if index==0 else ""}><summary><b>{title} s · {NAMES[mode]}</b>')
        cards=[]
        for arm in arms:
            r=case[arm]
            result='Timeout' if r['timeout'] else ('Hit' if r['hit'] else 'Miss')
            if r['contact_deg'] is not None:
                result+=f" {r['contact_deg']:.1f}°"
            html.append(f'<span class="{"hit" if r["hit"] else ""}">{LABELS[arm]} · {result}</span>')
            rows=[f for f in frames if f['seed']==str(seed) and f['arm']==arm and f['mode']==mode]
            cards.append(f'<section><h3>{LABELS[arm]}</h3><small>Visibility {r["coverage"]:.0%} · Longest gap {r["longest_gap_s"]:.2f} s</small>')
            cards.append(chart(rows,'speed','Requested speed (m/s)',-1,2,'#05796e'))
            cards.append(chart(rows,'alignment_error','Absolute alignment error',0,3,'#aa502a')+'</section>')
        html.append('</summary><article>'+''.join(cards)+'</article></details>')
    (root/'review.html').write_text(''.join(html)+'</html>',encoding='utf-8')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('roots',type=Path,nargs='+')
    for root in parser.parse_args().roots:
        generate(root)
