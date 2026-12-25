"""Replay fish approaching in following and opposing currents on the CPU."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import closing, initial, step, water


def check():
    fixture = """
const G=require('./grazing'),T=require('./grazing-trial'),p=T.pool('practice')
const data=[]
for(const deflect of [false,true])for(const surge of [-.55,.55])for(const c of p.cells){
 const cruise=T.cruise(p,c).memory
 const q=T.swim(p,c,G.prior,'closing',{cruise,z:88,radius:72,surge,deflect,record:true})
 data.push({...q,surge,deflect,traits:[c.g[0],c.g[2],c.diving[3],c.diving[1]]})
}
console.log(JSON.stringify(data))
"""
    rows = json.loads(subprocess.check_output(["node", "-e", fixture],
                                              cwd=Path(__file__).resolve().parents[1]))

    def tensor(x):
        return torch.tensor(x, dtype=torch.float64)

    motor, agility, fin, buoyancy = tensor([r["traits"] for r in rows]).unbind(-1)
    bed = tensor([[r["bed"][k] for k in "xyz"] for r in rows])
    pose = torch.cat((bed - tensor([58, 0, 0]), torch.zeros_like(bed[:, :1])), -1)
    s = initial(pose, age=210.)
    m = closing.initial(motor)
    forms = tensor([rows[0]["form"]])
    stream = tensor([[r["surge"], 0., 0.] for r in rows])
    bent = torch.tensor([r["deflect"] for r in rows])
    total = 0
    for i in range(max(r["tick"] for r in rows)):
        active = torch.tensor([i < r["tick"] for r in rows])
        frames = [r["frames"][min(i, r["tick"]-1)] for r in rows]
        cues = [f["cue"] for f in frames]
        visible = torch.tensor(["view" in q for q in cues]) & active
        total += int(active.sum())

        def equal(actual, expected, mask=active):
            torch.testing.assert_close(actual[mask], tensor(expected)[mask], atol=1e-9, rtol=0.)

        def channel(key):
            return tensor([q.get("view", {}).get(key, 0.) for q in cues])

        m = closing.track(m, channel("range"), channel("bearing"), channel("down"),
                          s.forward, visible)
        equal(m.count.double(), [q.get("count", 0) for q in cues])
        equal(m.drift, [q.get("drift", 0.) for q in cues])
        base = tensor([q.get("base", 0.) for q in cues])
        equal(closing.command(base, m), [q.get("drive", 0.) for q in cues], visible)
        flow = torch.where(bent[:, None], water.deflect(s.x, s.y, s.z, stream, forms), stream)
        equal(flow, [[f["flow"][k] for k in "xyz"] for f in frames])
        cmd = tensor([f["command"] for f in frames])
        s = step(s, cmd[:, :3], motor=motor, agility=agility, fin=fin, flow=flow,
                 pitch_command=cmd[:, 3], buoyancy=buoyancy, forms=forms)
        for name in "xyz":
            equal(getattr(s, name), [f[name] for f in frames])
    print(len(rows), "approaches,", total, "strokes, perceived drift, requested thrust and physics agree")


if __name__ == "__main__":
    check()
