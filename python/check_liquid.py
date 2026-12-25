"""Check staggered pressure projection, moving wakes, interpolation and contact sensing."""
from pathlib import Path
import json
import os
import subprocess
from types import SimpleNamespace
import torch
from colony_physics import liquid, optic

torch.set_num_threads(1)
root = Path(__file__).resolve().parents[1]


def tensor(x):
    return torch.tensor(x, dtype=torch.float64)


for width in [960, 1440]:
    d = json.loads(subprocess.check_output(['node', 'liquid-export.cjs', 'sound', '0', '--test'],
                   cwd=root, env={**os.environ, 'COLONY_WIDTH': str(width)}))
    mask, ambient = [tensor(d[k]).reshape(d['shape']) for k in ['mask', 'ambient']]
    v = torch.zeros_like(mask)
    for t, frame in enumerate(d['frames']):
        if t:
            state = SimpleNamespace(x=tensor(101+4*t), y=tensor(215), z=tensor(39),
                                    a=tensor(.17*t), pitch=tensor(.05*t))
            kicks = liquid.wake(state, tensor(.8), tensor(-.24), tensor(t))[None]
            torch.testing.assert_close(kicks, tensor(frame['kicks']), atol=1e-12, rtol=0)
        v = liquid.advance(v, mask, ambient, kicks if t else None, initial=t == 0)
        torch.testing.assert_close(liquid.sample(v, tensor(d['pos'])), tensor(frame['samples']), atol=1e-11, rtol=0)
        assert abs(liquid.divergence(v).square().mean().sqrt().item()-frame['div']) < 1e-12
        assert not (v*(1-mask)).any()
    print(width, 'six 3D fields, all wake pulses and 1080 water samples matched')

fixture = """
const O=require('./optic'),H=require('./hydro'),P=require('./pond'),E=require('./expanse-check.cjs')
const w=E.start('long',true,'sound','fork','tracks')
O.enable(w,'split')
const p=w.basins[0],c=p.cells[0],wall=p.ledges.walls[0],rows=[]
const raw=O.stroke
O.stroke=(p,c,a,hit,contact)=>{
 raw(p,c,a,hit,contact)
 rows.push({m:[c.hydro.eye.forward,c.hydro.eye.side,c.hydro.eye.down],
  state:[c.a,c.body.vx,c.body.vy,c.vz],flow:H.water(p,c),contact})
}
const integrate=H.integrate
for(let i=0;i<30;i++){
 const z=wall.z===52?97:49
 Object.assign(c,{a:0,x:wall.x-20,y:wall.y,z,yawRate:0,pitch:0,vz:0})
 Object.assign(c.body,{vx:1,vy:(i-15)*.08})
 const flow=H.water(p,c),act={thrust:.9,turn:0,pitch:0,bank:0,dive:0,view:[]}
 const old=H.move
 let before
 H.move=(pool,fish,a,speed)=>{
  const b=fish.body,mass=.82+.18*Math.min(1,c.age/180)
  const sink=H.buoyancy(c.diving[1],c.hydro.trim,c.z)
  before=integrate({x:b.vx,y:b.vy,z:c.vz},flow,c.a,c.pitch,c.roll||0,speed,0,sink,0,mass)
  old(pool,fish,a,speed,flow)
 }
 p.forest=null
 P.move(c,act,p);H.move=old
 const r=rows.at(-1)
 r.flow=Object.values(flow);r.impulse=[before.x-c.body.vx,before.y-c.body.vy,before.z-c.vz]
}
console.log(JSON.stringify(rows))
"""
rows = json.loads(subprocess.check_output(['node', '-e', fixture], cwd=root))
state = SimpleNamespace(**dict(zip(('a', 'vx', 'vy', 'vz'), tensor([r['state'] for r in rows]).unbind(-1))))
motion = optic.constrain(torch.zeros(len(rows), 3), torch.zeros(len(rows), 2), state,
                        tensor([r['impulse'] for r in rows]), tensor([r['flow'] for r in rows]))
torch.testing.assert_close(motion, tensor([r['m'] for r in rows]), atol=1e-12, rtol=0)
print('Thirty wall and slide cues matched')

# The water step must let a training loss reach both the incoming field
# and the stroke. Exercise scatter under autograd with two overlapping wakes.
v = torch.zeros_like(mask, requires_grad=True)
jets = tensor([[135, 300, 75, 1, 0, 0, .08, .01, 0],
               [126, 294, 75, 1, 0, 0, .04, .01, 0]]).requires_grad_()
out = liquid.advance(v, mask, torch.zeros_like(v), jets)
out.square().sum().backward()
for grad in (v.grad, jets.grad):
    assert torch.isfinite(grad).all() and grad.abs().max() > 0
print('Gradients through water advection, wake scatter and pressure passed')
