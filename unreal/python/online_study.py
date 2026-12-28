"""Fresh full-cadence evaluation with online, sensor-only skill decisions."""
import argparse
import json
from pathlib import Path
import torch
from skill_brain import Selector
from study import pool
from trials import Study, trial


class Policy:
    def __init__(self, path, blind):
        self.model = Selector(path.stem)
        self.model.load_state_dict(torch.load(path,map_location="cpu",weights_only=True))
        self.model.eval()
        self.blind = blind

    @torch.no_grad()
    def __call__(self, eyes, sensors):
        x = pool(eyes)
        if self.blind:
            x.zero_()
        q,_ = self.model(x[None],torch.from_numpy(sensors)[None])
        return int((q[0,:2] if len(x)==3 else q[0,2:]).argmax())


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("paths",type=Path,nargs="+")
    ap.add_argument("--stride",type=int,default=1)
    ap.add_argument("--start",type=int,default=40000)
    ap.add_argument("--count",type=int,default=4)
    args = ap.parse_args()
    torch.set_num_threads(1)
    env = Study(full=True)
    try:
        for i in range(args.count):
            seed = args.start+i*args.stride
            for path in args.paths:
                for blind in (False,True):
                    policy = Policy(path,blind)
                    row = trial(env,seed,0,0,policy)
                    print(json.dumps(dict(seed=seed,blind=blind,model=path.stem,
                        **{k:v for k,v in row.items() if k not in ("eyes","sensors")})),flush=True)
    finally:
        env.close()
