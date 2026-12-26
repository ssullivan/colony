"""Collect completed per-seed runs. Read results without loading any cameras."""
import csv
import json
import statistics as st
import sys
from pathlib import Path

out = Path(__file__).parent
if len(sys.argv)>1:
    base=Path(sys.argv[1])
    def read(name):
        return json.loads((base/name).read_text())
    data=[]
    for i in range(1,25):
        for mode in ('normal','sparse','both','rotate','shuffle','frozen','eight'):
            row=read(f'life/{i}-{mode}.json' if mode!='eight' else f'fine-life/{i}.json')
            assert int(row['seed'])==i and row['ticks']==320 and row['founders']==8
            row['mode']=mode
            data.append(row)
    (out/'lives.jsonl').write_text(''.join(json.dumps(row,separators=(',',':'))+'\n' for row in data))
    def table(file,rows):
        with (out/file).open('w',newline='') as f:
            fields=list(dict.fromkeys(k for r in rows for k in r))
            w=csv.DictWriter(f,fieldnames=fields,lineterminator='\n')
            w.writeheader()
            for row in rows:
                w.writerow({k:round(v,9) if isinstance(v,float) else v for k,v in row.items()})
    scores=[]
    sensors=[]
    for i in range(1,25):
        for bits,folder in [(4,'samples'),(8,'fine')]:
            obj=read(f'{i}.score' if bits==4 else f'fine/{i}.score')
            assert obj['seed']==i
            camera=read(f'{folder}/{i}.json')
            sensors.append(dict(bits=bits,visible=obj['visible'],**camera.pop('counts'),**camera))
            rows=obj['metrics']
            if bits==4:
                rows.update(read(f'samples/{i}.post'))
            for name,metrics in rows.items():
                scores.append(dict(bits=bits,seed=i,name=name,**metrics))
    table('probes.csv',scores)
    table('sensors.csv',sensors)

def interval(v):
    assert len(v)==24
    d=2.069*st.stdev(v)/len(v)**.5
    return round(st.mean(v),4),round(d,4)
with (out/'probes.csv').open() as f:
    scores=list(csv.DictReader(f))
def vals(name,key='identity',bits=4):
    return [float(r[key]) for r in scores if r['bits']==str(bits) and r['name']==name]
for name in dict.fromkeys(r['name'] for r in scores):
    a,b=vals(name),vals(name,bits=8)
    print(name,round(st.mean(a)*100,2),round(st.mean(b)*100,2) if b else '',
          interval([100*(v-u) for u,v in zip(a,b)]) if b else '')
for a,b in [('kenyonRBF','detailRBF'),('bothRBF','directRBF'),('factorMB','factor'),('attention12','factor'),('attention','attention12'),('bothPostRBF','normalPostRBF')]:
    print(a,b,interval([100*(u-v) for u,v in zip(vals(a),vals(b))]))
with (out/'sensors.csv').open() as f:
    sensors=list(csv.DictReader(f))
for b in ['4','8']:
    def total(key):
        return sum(float(r[key]) for r in sensors if r['bits']==b)
    print(b,'RMSE',(total('error')/total('photons'))**.5,'lost',total('lost'),'of',total('photons'),'visible',total('visible'),'motor',total('changed'),total('tested'))
lives=[json.loads(r) for r in (out/'lives.jsonl').read_text().splitlines()]
for m in dict.fromkeys(r['mode'] for r in lives):
    rows=[r for r in lives if r['mode']==m]
    print(m,[sum(r[k] for r in rows) for k in ('bites','harmful','meals','alive')], interval([100*r['towards']/r['looks'] for r in rows]))
    print('paired bites',interval([r['bites']-c['bites'] for r,c in zip(rows,[a for a in lives if a['mode']=='normal'])]))
