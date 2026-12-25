"""Cross-check the exported schedule, private forecasts and moving sediment."""
import json
import subprocess
from pathlib import Path

import torch
from colony_physics import tide_school as school

root = Path(__file__).resolve().parents[1]
data = json.loads((root/'visibility-v78.json').read_text())
source = """
const S=require('./tide-school'),V=require('./visibility'),W=require('./shoal-water')
const d=require('./visibility-v78.json')
const forecasts=[]
for(const lessons of [d.training,d.slowTraining])for(const r of d.test)for(const water of [r.clearing,r.clouding]){
 const m={visibility:S.train(lessons)},scores={scored:0,clearings:0,trendError:0,levelError:0}
 forecasts.push([...water.warmup,...water.sight].map(x=>{
  const v=V.predict(m.visibility,x)
  V.commit(m,v,scores,false)
  return [v.forecast,v.pooled]
 }))
}
const beds=[W.patch(12,30,2),W.patch(834,695,4,63,-1.1,1.2)]
const samples=Array.from({length:256},(_,t)=>{
 const o={x:(t*113)%960,y:(t*13)%720,z:t%180}
 return [o.x,o.y,o.z,t,W.opacity(beds,t,o),W.light(beds,t,o)]
})
console.log(JSON.stringify({forecasts,samples,beds:beds.map(b=>Object.values(b))}))
"""
js = json.loads(subprocess.check_output(['node', '-e', source], cwd=root))


def tensor(values):
    return torch.tensor(values, dtype=torch.float64)


training, tests = [], []
for lessons in [data['training'], data['slowTraining']]:
    for pair in data['test']:
        for name in ['clearing', 'clouding']:
            training.append([lesson['sight'] for lesson in lessons])
            tests.append(pair[name]['warmup'] + pair[name]['sight'])
state = school.train(tensor(training))
rows = []
for observation in tensor(tests).unbind(1):
    forecast, pooled, state = school.step(state, observation)
    rows.append(torch.stack((forecast, pooled), dim=1))
torch.testing.assert_close(torch.stack(rows, dim=1), tensor(js['forecasts']), rtol=0, atol=1e-12)
x, y, z, t, opacity, light = tensor(js['samples']).unbind(-1)
a, b = school.optics(x, y, z, t, tensor(js['beds']))
torch.testing.assert_close(a, opacity, rtol=0, atol=1e-12)
torch.testing.assert_close(b, light, rtol=0, atol=1e-12)
print('5,712 paired predictions and 256 water samples match JavaScript')
