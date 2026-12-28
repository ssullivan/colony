"""Open-loop CPU timing from saved observations. No Unreal or motor hardware."""
import argparse
import json
import platform
from pathlib import Path
import time
import numpy as np
import torch
from eval_fovea import models,swim
from online_study import Policy


class Replay:
    def __init__(self,path):
        self.data = json.loads(path.read_text())
        self.rows = self.data["diagnostic"]
        self.images = np.load(path.with_suffix(".npy"))
        if len(self.images)!=len(self.rows):
            raise ValueError("Replay requires full camera capture")
        self.mem = bytes(256)
        self.optics = (85.,.06,0.)
        self.aim = (0.,0.)

    def read(self):
        i = min(self.i,len(self.rows)-1)
        r = self.rows[i]
        self.eye_pose = r["pose"]
        return dict(eyes=self.images[i],sensors=np.array(r["sensors"],dtype=np.float32)),dict(distance=r["distance"],hits=0)

    def reset(self,seed):
        self.i = 0
        result = self.read()
        self.start = time.perf_counter()
        return result

    def step(self,action):
        self.times.append((time.perf_counter()-self.start)*1000)
        self.i += 1
        obs,info = self.read()
        self.start = time.perf_counter()
        return obs,0.,self.i>=len(self.rows),False,info


def benchmark(checkpoint,trace,repeats):
    torch.set_num_threads(1)
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    # A copied workspace may have a different absolute root.
    for name in ("nav","body"):
        raw = str(ck[name]).replace(chr(92),"/")
        if not Path(raw).is_file():
            ck[name] = str(Path(__file__).resolve().parent/"runs"/raw.split("/runs/")[-1])
    policy = Policy(Path(ck["nav"]),False)
    model = dict(models(ck))["world"]
    env = Replay(trace)
    results = []
    for _ in range(repeats+1):
        env.times = []
        swim(env,ck,policy,model,env.data["seed"],stage=4)
        results.append(env.times[1:])
    ms = np.concatenate(results[1:])
    print(platform.platform(),platform.machine(),torch.__version__)
    print("CPU thread count",torch.get_num_threads(),"ticks",len(ms),
          "median/p95/p99 ms",np.percentile(ms,[50,95,99]),"under 51 ms",np.mean(ms<51))


def bundle(checkpoint,trace,out):
    """Copy local Python dependencies, fitted tables and a single inert trace."""
    import ast
    from io import BytesIO
    import zipfile
    root = Path(__file__).resolve().parent
    ck = torch.load(checkpoint,map_location="cpu",weights_only=True)
    with zipfile.ZipFile(out,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=2) as z:
        queue = ["bench_robot"]
        seen = set()
        while queue:
            name = queue.pop()
            file = root/(name+".py")
            if name in seen or not file.is_file():
                continue
            seen.add(name)
            z.write(file,"python/"+file.name)
            for node in ast.walk(ast.parse(file.read_text(encoding="utf-8-sig"))):
                if isinstance(node,ast.ImportFrom) and node.module:
                    queue.append(node.module)
                if isinstance(node,ast.Import):
                    queue.extend(a.name for a in node.names)
        for file in root.glob("*.csv"):
            z.write(file,"python/"+file.name)
        for key in ("nav","body"):
            file = Path(ck[key])
            relative = "python/runs/"+key+"/"+file.name
            z.write(file,relative)
            ck[key] = relative
        data = BytesIO()
        torch.save(ck,data)
        z.writestr("active.pt",data.getvalue())
        z.write(trace,"swim.json")
        z.write(trace.with_suffix(".npy"),"swim.npy")
        z.writestr("README.txt","""Colony CPU replay
Use a Python environment with PyTorch, NumPy, Pillow and Gymnasium.
Run from the extracted folder

python python/bench_robot.py active.pt swim.json --repeats 5

No Unreal, camera or actuator connection is used. Commands are discarded.
The first complete pass and first frame of each pass are excluded.
Results time CPU perception, memory, planning and motor inference on recorded
inputs. This does not measure live sensor capture, IO, safety or steering quality.
Test sustained timing under the robot's intended thermal and power limits.
""")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("checkpoint",type=Path)
    parser.add_argument("trace",type=Path)
    parser.add_argument("--repeats",type=int,default=3)
    parser.add_argument("--bundle",type=Path)
    args = parser.parse_args()
    if args.bundle:
        bundle(args.checkpoint,args.trace,args.bundle)
    else:
        benchmark(args.checkpoint,args.trace,args.repeats)
