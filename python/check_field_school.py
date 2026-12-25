"""Compare the browser, cyclic memory and online readout with PyTorch."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import field_school as school

root = Path(__file__).resolve().parents[1]
source = """
const V=require('./visibility'),B=require('./field-brain')
const data=require('./field-examples').map(({rows})=>{
 const m={},s={scored:0,clearings:0,trendError:0,levelError:0}
 return rows.map(([b,l,c,d])=>{
  const q=V.predict(m.visibility,4*b,[l,c,d])
  V.commit(m,q,s,false)
  return {x:[b,l,c,d],h:q.field.h,base:q.field.base,online:q.forecast,
   current:B.current(B.input(b,l,c,d)),delta:m.visibility.personal?.slice()??Array(13).fill(0)}
 })
})
console.log(JSON.stringify({data,weights:require('./field-weights')}))
"""
raw = json.loads(subprocess.check_output(['node', '-e', source], cwd=root))


@torch.no_grad()
def check():
    recurrent = school.load(raw["weights"])
    control = school.load(raw["weights"], recurrent=False)
    n = 0
    for rows in raw["data"]:
        def values(name):
            return torch.tensor([r[name] for r in rows], dtype=torch.float64)
        x = values("x")
        logits, hidden = recurrent(x[None])
        current, _ = control(x[None])
        torch.testing.assert_close(logits[0].sigmoid(), values("base"), rtol=0, atol=1e-10)
        torch.testing.assert_close(current[0].sigmoid(), values("current"), rtol=0, atol=1e-10)
        torch.testing.assert_close(hidden[0], values("h"), rtol=0, atol=1e-10)
        forecasts, deltas = [], []
        delta = x.new_zeros(13)
        for t in range(len(x)):
            forecasts.append((logits[0, t] + delta[-1] + hidden[0, t] @ delta[:12]).sigmoid())
            if t >= 16 and x[t-16, 0] <= 12:
                target = (x[t-15:t+1, 0] == 16).any().double()
                delta = school.learn(delta, hidden[0, t-16], forecasts[t-16], target)
            deltas.append(delta)
        torch.testing.assert_close(torch.stack(forecasts), values("online"), rtol=0, atol=1e-10)
        torch.testing.assert_close(torch.stack(deltas), values("delta"), rtol=0, atol=1e-10)
        n += len(rows)
    print(n, "strokes match for recurrent states, both networks and private updates")


if __name__ == "__main__":
    check()
