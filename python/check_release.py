"""Compare JS and PyTorch for all test commands and private updates."""
import gzip
import json
import subprocess
from pathlib import Path
import torch
from colony_physics import release

root = Path(__file__).resolve().parents[1]
torch.set_num_threads(1)
source = """
const {dataset,score}=require('./release-study.cjs')
const out=[]
for(const sea of dataset().test)score(sea,({personal,flat})=>out.push([personal.pick,
 personal.views.map((v,i)=>[v.pressure,v.pain,flat.views[i].pressure,flat.views[i].pain])]))
console.log(JSON.stringify(out))
"""
js = json.loads(subprocess.check_output(['node', '-e', source], cwd=root))
with gzip.open(root/'release-v81.json.gz') as f:
    rows = [((s['seed'], e['id']), e) for s in json.load(f)['test'] for e in s['events']]


def model(name):
    params = json.loads((root/name).read_text().splitlines()[1].split('=', 1)[1])
    return release.load(params).double()


x = torch.tensor([[e['x']+cmd for cmd in e['cmd']] for _, e in rows], dtype=torch.float64)
brain = model('release-weights.js')
with torch.no_grad():
    flat, _ = model('release-pooled.js').predict(release.pool(x))
    logits, hidden = brain(x)
    fixed, features = brain.predict(x)
    personal = fixed.clone()
    memory = {}
    for i, (key, e) in enumerate(rows):
        delta = memory.get(key, x.new_zeros(25))
        personal[i, :, 0] = (logits[i, :, 0]+features[i] @ delta).sigmoid()
        memory[key] = release.learn(delta, features[i, 0], personal[i, 0, 0], e['y'][0][0])
    reference = torch.tensor([q[1] for q in js], dtype=x.dtype)
    torch.testing.assert_close(torch.cat([personal, flat], -1), reference, rtol=0, atol=1e-10)
    cost = personal[..., 0]+3*personal[..., 1]
    cost[:, 1:] += .18
    assert cost.argmin(1).tolist() == [r[0] for r in js]
    assert (personal[..., 0] != fixed[..., 0]).any()
print(len(memory), 'individual histories and', len(js)*8, 'one-stroke forecasts match')
