"""Replay 32 actual approaches. Only JS motor requests and the initial body are supplied."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import grazing, initial, step, touch

root = Path(__file__).resolve().parents[1]
fixture = """
const G=require('./grazing'),T=require('./grazing-trial'),p=T.pool('practice')
console.log(JSON.stringify(p.cells.map(c=>{
 let gain=G.prior
 const rows=[]
 for(let j=0;j<4;j++){
  const q=T.swim(p,c,gain,'learn',{record:true,train:true})
  gain=q.gain;rows.push(q)
 }
 return {rows,traits:[c.g[0],c.g[2],c.diving[3],c.diving[1]]}
})))
"""


def tensor(x):
    return torch.tensor(x, dtype=torch.float64)


def check():
    data = json.loads(subprocess.check_output(["node", "-e", fixture], cwd=root))
    motor, agility, fin, buoyancy = tensor([r["traits"] for r in data]).unbind(-1)
    memory = grazing.initial(motor)
    for lesson in range(4):
        rows = [r["rows"][lesson] for r in data]
        bed = tensor([[q["bed"][k] for k in "xyz"] for q in rows])
        pose = torch.cat((bed-tensor([58, 0, 0]), torch.zeros_like(bed[:, :1])), -1)
        s = initial(pose, age=210.)
        memory = grazing.Memory(memory.gain, torch.zeros_like(memory.effort))
        torch.testing.assert_close(grazing.command(memory), tensor([q["drive"] for q in rows]))
        pads = touch.initial(s)
        forms = tensor([rows[0]["form"]])
        for i in range(max(q["tick"] for q in rows)):
            pads = touch.read(pads, touch.surface(s, forms=forms))
            active = torch.tensor([i < q["tick"] for q in rows])
            end = torch.tensor([i+1 == q["tick"] for q in rows])
            frame = [q["frames"][min(q["tick"]-1, i)] for q in rows]
            cmd = tensor([f["command"] for f in frame])
            s, lost = step(s, cmd[:, :3], motor=motor, agility=agility, fin=fin,
                           pitch_command=cmd[:, 3], buoyancy=buoyancy, forms=forms,
                           return_impact=True)
            pad = touch.impact(s, lost)[:, 0]
            _, _, pain = grazing.first_impact(s, lost)
            bite, scatter = grazing.harvest(s, lost, bed, active)
            for val, target in ((s.x, "x"), (s.z, "z"), (pain, "pain"), (pad, "pad")):
                torch.testing.assert_close(val[active], tensor([f[target] for f in frame])[active],
                                           atol=1e-9, rtol=0)
            assert torch.equal(bite, end & torch.tensor([bool(q["bite"]) for q in rows]))
            assert torch.equal(scatter, end & torch.tensor([bool(q["scattered"]) for q in rows]))
            eligible = active & (pads.signal[:, 0] < .08) & torch.tensor([f["grazing"] for f in frame])
            memory = grazing.update(memory, cmd[:, 1], pad, pain, eligible=eligible)
        torch.testing.assert_close(memory.gain, tensor([q["gain"] for q in rows]), atol=1e-9, rtol=0)
    print("32 approaches passed across JS and PyTorch, including snout pressure, pain, harvest and learning")


if __name__ == "__main__":
    check()
