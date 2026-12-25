"""Match every remembered position and search decision during actual JS turns."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import reef_memory as reef


def check():
    fixture = """
const T=require('./grazing-trial'),R=require('./recall-trial'),p=T.pool('practice')
const rows=[]
for(const c of p.cells){
 const cruise=T.cruise(p,c).memory
 for(const turn of [-1,1])for(const taken of [false,true]){
  const r=R.swim(p,c,cruise,'own',{turn,taken,surge:.32,side:-1,record:true,teach:true})
  rows.push({frames:r.frames,trust:r.trust})
 }
}
console.log(JSON.stringify(rows))
"""
    data = json.loads(subprocess.check_output(["node", "-e", fixture],
                                              cwd=Path(__file__).resolve().parents[1]))

    rows = [r["frames"] for r in data]

    def tensor(values):
        return torch.tensor(values, dtype=torch.float64)

    m = reef.initial(torch.zeros(len(rows), dtype=torch.float64))
    searches = returns = stops = 0
    confidence = m.trust.clone()
    for i in range(max(map(len, rows))):
        frames = [r[min(i, len(r)-1)] for r in rows]
        active = torch.tensor([i < len(r) for r in rows])

        def col(key):
            return tensor([f[key] for f in frames])

        if i:
            m = reef.advance(m, col("flow"), col("yaw"), col("pitch"), col("roll"))
        valid = torch.tensor([bool(f.get("file")) for f in frames])
        assert torch.equal(valid[active], m.valid[active])
        target = tensor([[(f.get("file") or {}).get(k, 0) for k in ("front", "side", "down")]
                         for f in frames])
        torch.testing.assert_close(m.point[active & valid], target[active & valid], rtol=0., atol=1e-9)
        view = tensor([[f.get("view", {}).get(k, 0) for k in ("range", "bearing", "down")]
                       for f in frames])
        m_before = m._replace(trust=confidence)
        m, search, found, empty = reef.look(m_before, view, col("visible").bool(),
                                             active & ~col("escape").bool(), 80., learn=False)
        learning, *_ = reef.look(m_before, view, col("visible").bool(),
                                 active & ~col("escape").bool(), 80., learn=True)
        confidence = torch.where(active, learning.trust, confidence)
        assert torch.equal(m.trust, m_before.trust)
        assert torch.equal(search, col("search").bool() & active)
        assert torch.equal(empty, col("empty").bool() & active)
        command = reef.orient(m, col("yaw"))
        torch.testing.assert_close(command[search, 0], col("turn")[search], rtol=0., atol=1e-9)
        searches += int(search.sum())
        returns += int(found.sum())
        stops += int(empty.sum())
    torch.testing.assert_close(confidence, tensor([r["trust"] for r in data]))
    assert searches > 0 and returns > 0 and stops > 0
    print(len(rows), "turns,", searches, "search strokes,", returns, "matches,", stops, "empty views")


if __name__ == "__main__":
    check()
