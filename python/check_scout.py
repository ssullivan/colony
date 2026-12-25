"""Drive the batched learner with the same views and route proposals as JS."""
from pathlib import Path
import json
import subprocess

import torch
from colony_physics import reef_map, scout


def check():
    source = """
const pool=require('./grazing-trial').pool('compass'),S=require('./scout-trial')
const rows=[]
for(const c of pool.cells.slice(0,3))for(const opening of [8,16,Infinity])for(const value of [.125,.5]){
 const r=S.swim(pool,c,'scout',{heading:-.12,record:true,opening,history:{value},limit:25})
 rows.push({value,learned:r.learned,frames:r.frames.slice(0,25).map(f=>({
  goal:[f.route.front,f.route.side],model:Object.values(f.motion),sight:f.range,
  command:[f.look?.turn??f.q.turn,f.look?.thrust??f.q.thrust],
  points:f.q.view.map(x=>[x.front,x.side])}))})
}
console.log(JSON.stringify(rows))
"""
    rows = json.loads(subprocess.check_output(["node", "-e", source],
                                             cwd=Path(__file__).resolve().parents[1]))
    def batch(key, frames):
        return torch.tensor([f[key] for f in frames], dtype=torch.float64)
    value = batch("value", rows)
    memory = scout.initial(value)._replace(value=value)
    for t in range(25):
        frames = [row["frames"][t] for row in rows]
        surface = reef_map.initial(value)
        for i, frame in enumerate(frames):
            n = len(frame["points"])
            if n:
                surface.points[i, :n] = torch.tensor(frame["points"], dtype=value.dtype)
                surface.valid[i, :n] = True
        model, goal = batch("model", frames), batch("goal", frames)
        plan = reef_map.choose(model, goal, surface)
        action, memory = scout.step(memory, goal, surface, batch("sight", frames),
                                    model[:, 1], plan, value.bool())
        torch.testing.assert_close(action, batch("command", frames), rtol=0, atol=1e-9)
    for key in ("value", "samples", "skips"):
        expected = batch(key, [row["learned"] for row in rows])
        torch.testing.assert_close(getattr(memory, key).double(), expected)
    print("450 route commands and 18 final private estimates match JavaScript")


if __name__ == "__main__":
    check()
