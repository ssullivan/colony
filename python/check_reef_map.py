"""Replay identical surface observations in the JS and PyTorch route models."""
import json
from pathlib import Path
import subprocess

import torch
from colony_physics import reef_map as reef


def check():
    source = """
const p=require('./grazing-trial').pool('compass'),F=require('./fork-trial')
const data=[]
for(const c of p.cells.slice(0,4))for(const side of [-1,1]){
 const r=F.swim(p,c,'solid',{side,heading:-.12,record:true})
 data.push({survey:r.survey,frames:r.frames.slice(0,40).map(f=>({
  goal:[f.route.front,f.route.side],pressure:f.pressure,model:Object.values(f.motion),step:f.step,command:[f.q.turn,f.q.thrust],
  path:f.q.path,predicted:f.q.predicted,points:f.q.view}))})
}
console.log(JSON.stringify(data))
"""
    data = json.loads(subprocess.check_output(["node", "-e", source],
                                              cwd=Path(__file__).resolve().parents[1]))

    def tensor(values):
        return torch.tensor(values, dtype=torch.float64)

    def points(rows):
        n = max(map(len, rows))
        arr = tensor([[[p["front"], p["side"]] for p in row]+[[0, 0]]*(n-len(row)) for row in rows])
        mask = torch.arange(n) < torch.tensor(list(map(len, rows)))[:, None]
        return arr.reshape(len(rows), n, 2), mask

    level = tensor([r["frames"][0]["pressure"] for r in data])
    m = reef.merge(reef.initial(level), *points([r["survey"] for r in data]),
                   torch.full_like(level, 80.), level)
    for _ in range(6):
        m = reef.advance(m, level*0, level.new_zeros((len(data), 2)))
    comparisons = 0
    for t in range(40):
        frames = [r["frames"][t] for r in data]
        level = tensor([f["pressure"] for f in frames])
        view, seen = points([[p for p in f["points"] if p["age"] == 0] for f in frames])
        m = reef.merge(m, view, seen, torch.full_like(level, 28.), level)
        truth, valid = points([f["points"] for f in frames])
        torch.testing.assert_close(m.valid.sum(1), valid.sum(1))
        torch.testing.assert_close(m.points[m.valid], truth[valid])
        # The distances and bearings are the fish's own meal estimate.
        goal = tensor([f["goal"] for f in frames])
        result = reef.choose(tensor([f["model"] for f in frames]), goal, m)
        for i, f in enumerate(frames):
            torch.testing.assert_close(result.path[i, :result.length[i]], tensor(f["path"]))
        predicted = result.projected[torch.arange(len(frames)), result.scores.argmin(-1)]
        torch.testing.assert_close(predicted, tensor([f["predicted"] for f in frames]))
        torch.testing.assert_close(result.command, tensor([f["command"] for f in frames]))
        step = tensor([f["step"] for f in frames])
        m = reef.advance(m, step[:, 0], step[:, 1:])
        comparisons += len(frames)
    print(comparisons, "maps, paths, projected positions and motor commands match JS")


if __name__ == "__main__":
    check()
