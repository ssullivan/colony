"""Compare batched route commands and all 11 forecasts to JS."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics.wayfinding import choose, gap


def check():
    fixture = """
const W=require('./wayfinding'),G=require('./grazing-trial'),T=require('./wayfinding-trial')
const p=G.pool('compass'),out=[]
for(const c of p.cells){
 const m=T.practice(p,c)
 const row=T.swim(p,c,'plan',{practice:m,record:true})
 for(const f of row.frames.filter((f,i)=>f.q&&i%11===0)){
  const model={turn:m.turn,yaw:.08,speed:m.speed,driftF:-.1,driftS:.13}
  const goal={front:f.route.front,side:f.route.side}
  const results={}
  for(const mode of ['plan','short','mirror','direct']){
   const q=W.choose(model,goal,f.q.view,mode,true,drive=>.22*drive)
   results[mode]={options:q.options.map(o=>[o.front,o.side,o.clear,o.left,o.cost+30*(o.feel??.22*o.thrust)]),
    command:[q.turn,q.thrust],offset:q.offset,burden:q.options.map(o=>.22*o.thrust)}
  }
  const reflex=W.choose(model,goal,f.q.view,'gap')
  out.push({gap:[reflex.turn,reflex.thrust],model:Object.values(model),goal:Object.values(goal),points:f.q.view.map(v=>[v.front,v.side]),results})
 }
}
console.log(JSON.stringify(out))
"""
    rows = json.loads(subprocess.check_output(["node", "-e", fixture],
                                              cwd=Path(__file__).resolve().parents[1]))
    def tensor(values):
        return torch.tensor(values, dtype=torch.float64)
    models = tensor([r["model"] for r in rows])
    goals = tensor([r["goal"] for r in rows])
    n = max(len(r["points"]) for r in rows)
    points = tensor([r["points"] + [[0, 0]]*(n-len(r["points"])) for r in rows])
    mask = torch.arange(n) < torch.tensor([len(r["points"]) for r in rows])[:, None]
    for mode in ("plan", "short", "mirror", "direct"):
        def expected(key):
            return tensor([r["results"][mode][key] for r in rows])
        q = choose(models, goals, points, mask, mode, expected("burden"))
        torch.testing.assert_close(q.command, expected("command"))
        torch.testing.assert_close(q.offset, expected("offset"))
        actual = torch.cat([q.endpoints, q.clearance[..., None], q.remaining[..., None], q.cost[..., None]], -1)
        torch.testing.assert_close(actual, expected("options"), atol=1e-9, rtol=1e-9)
    torch.testing.assert_close(gap(models, goals, points, mask), tensor([r["gap"] for r in rows]))
    assert not choose(models, goals, points[:, :0], mask[:, :0]).selected.any()
    print(len(rows)*44, "candidate paths and costs match JS")


if __name__ == "__main__":
    check()
