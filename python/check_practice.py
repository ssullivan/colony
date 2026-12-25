"""Check full JS and CPU tensor cruise responses, stroke by stroke."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import initial, practice, step


def check():
    fixture = """
const T=require('./grazing-trial'),G=require('./grazing'),p=T.pool('practice')
console.log(JSON.stringify(p.cells.map(c=>{
 const {frames,memory}=T.cruise(p,c,40,true)
 return {frames,request:G.practice.command(memory),motor:c.g[0],buoyancy:c.diving[1]}
})))
"""
    rows = json.loads(subprocess.check_output(["node", "-e", fixture],
                                              cwd=Path(__file__).resolve().parents[1]))

    def column(items, name):
        return torch.tensor([item[name] for item in items], dtype=torch.float64)

    motor = column(rows, "motor")
    pose = motor.new_tensor([[160, 350, 76, 0]]).expand(len(rows), -1)
    s = initial(pose, age=210.)
    m = practice.initial(motor)
    for i in range(40):
        frames = [r["frames"][i] for r in rows]
        thrust = column(frames, "thrust")
        zero = torch.zeros_like(thrust)
        s = step(s, torch.stack((zero, thrust, zero), -1),
                 pitch_command=column(frames, "pitch"), motor=motor,
                 buoyancy=column(rows, "buoyancy"))
        flow = torch.stack((s.forward, s.side, s.down), -1)
        torch.testing.assert_close(flow, column(frames, "flow"), rtol=0., atol=1e-10)
        clear = (s.side.abs() < .4) & (s.down.abs() < .4)
        m = practice.stroke(m, thrust, s.forward, clear)
        for name in m._fields:
            torch.testing.assert_close(getattr(m, name).double(), column(frames, name),
                                       rtol=0., atol=1e-10)
    torch.testing.assert_close(practice.command(m), column(rows, "request"))
    stopped = practice.stroke(m, thrust, s.forward, ~clear)
    assert (stopped.steps == 0).all()
    torch.testing.assert_close(stopped.weight, m.weight)
    print("320 cruise strokes, six memory fields, transfer and interruption passed")


if __name__ == "__main__":
    check()
