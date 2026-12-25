"""Replay identical sensory streams through the browser and PyTorch learners."""
from pathlib import Path
import json
import subprocess
from types import SimpleNamespace

import torch
from colony_physics import optic

fixture = r"""
const O=require('./optic')
const rows=Array.from({length:8},(_,j)=>{
 const eye=O.hatch(process.argv[1])
 return Array.from({length:192},(_,t)=>{
  if(t===118&&j<4)O.cross(eye)
  const flow=[.31+.07*Math.cos(t*.09),.035*Math.sin(t*.2),-.12]
  const pitch=.09*j,roll=.18*Math.sin(t/20),yaw=j%2?.009:0
  const learn=!(j===2&&t>50),reset=t===88&&j===3
  const view=[0,1,2,3].map(i=>({kind:i,front:60+32*i-4*Math.floor(t/(t<98?4:6)),side:i*12}))
  if(j===4)view[1]={...view[0]}
  if(j===5||j===6&&t>120)view.length=0
  const thrust=O.command(eye,j===1&&t===31?-.25:.54)
  O.advance(eye,reset?null:view,flow,pitch,roll,yaw,thrust,learn)
  return {flow,pitch,roll,yaw,reset,learn,view:view.map(r=>[r.kind,r.front,r.side]),
   y:[thrust,eye.forward,eye.side,eye.down,eye.samples,eye.response,eye.reference,O.predict(eye,.49)??0]}
 })
})
console.log(JSON.stringify(rows))
"""
def check(dtype, split):
    mode = "split" if split else "learn"
    rows = json.loads(subprocess.check_output(["node", "-e", fixture, mode], cwd=Path(__file__).resolve().parents[1]))

    def tensor(x):
        return torch.tensor(x, dtype=dtype)

    eye = optic.initial(tensor([0.]*len(rows)), split=split)
    for t, batch in enumerate(zip(*rows)):
        if t == 118:
            eye = optic.cross(eye, torch.arange(len(rows)) < 4)
        forward, side, down = tensor([r["flow"] for r in batch]).unbind(-1)
        state = SimpleNamespace(forward=forward, side=side, down=down,
                                **{k: tensor([r[k] for r in batch]) for k in ("pitch", "roll", "yaw")})
        view = tensor([r["view"] or [[-1., 0., 0.]]*4 for r in batch])
        thrust = optic.command(eye, tensor([-.25 if j == 1 and t == 31 else .54 for j in range(len(rows))]))
        eye = optic.advance(eye, view, state, thrust, learn=tensor([r["learn"] for r in batch]),
                            reset=tensor([r["reset"] for r in batch]))
        forecast = torch.where(eye.samples >= 4, optic.predict(eye, .49), 0.)
        actual = torch.stack((thrust, *eye.motion.unbind(-1), eye.samples, eye.response, eye.reference, forecast), -1)
        tol = 1e-10 if dtype == torch.float64 else 2e-5
        torch.testing.assert_close(actual, tensor([r["y"] for r in batch]), atol=tol, rtol=tol)
    print(mode, dtype, "8 swimmers x 192 strokes matched")


for precision in (torch.float64, torch.float32):
    check(precision, False)
    check(precision, True)
