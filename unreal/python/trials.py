"""Counterfactual motor-skill data from an isolated Unreal worker.

Policy decisions are climb profile and final turn. The same fixed feedback-free
motor skills are used in every arm. Truth is saved for scoring and losses only.
"""
import argparse
import mmap
from pathlib import Path
import time
import numpy as np
from bridge import Colony, SIZE

ROOT = Path(__file__).parent / "runs" / "choices"
CHANNEL = r"Local\ColonyStudy1"
# Up impulse, descent start, final heading decision, maximum trial length.
PROFILES = [(9, 53, 84, 145), (13, 67, 104, 183)]
TURNS = [-.65, 0., .65]


class Study(Colony):
    def __init__(self, full=False):
        super().__init__(buffer=mmap.mmap(-1, SIZE, tagname=CHANNEL), timeout=120)
        self.full = full
        self.read()
        if self.mem[76:84] != b"TRN1STU1":
            raise RuntimeError("Wrong worker. Start study-worker.cmd.")

    def exchange(self, action, reset=False, seed=0):
        self.mem[124:128] = b"SKIP" if self.skip and not reset else bytes(4)
        obs, info = super().exchange(action, reset, seed)
        if bool(self.mem[84]) != (reset or not self.skip):
            raise RuntimeError("Study frame validity mismatch")
        if not self.mem[84]:
            del obs["eyes"]
        return obs, info

    skip = False


def trial(env, seed, climb, turn, policy=None, pilot=None):
    up, dive, steer, limit = PROFILES[climb]
    frames = [0, 3, 6, 24, 42, dive, steer-10, steer, steer+12, steer+24]
    eyes = np.zeros((len(frames), 2, 256, 256), np.uint8)
    aux = np.zeros((len(frames), 15), np.float32)
    obs, info = env.reset(seed=seed)
    start = info["seconds"]
    closest = info["distance"]
    reached = False
    valid = 0
    t = 0
    while t < limit:
        if t in frames:
            eyes[valid], aux[valid] = obs["eyes"], obs["sensors"]
            valid += 1
            if policy is not None and valid in (3,8):
                choice = policy(eyes[:valid].copy(), aux[:valid].copy())
                if valid == 3:
                    climb = choice
                    up, dive, steer, limit = PROFILES[climb]
                    frames[5:] = [dive, steer-10, steer, steer+12, steer+24]
                else:
                    turn = choice
        pitch = 1 if t < up else -1 if dive <= t < dive+2*up else 0
        yaw = TURNS[turn] if steer <= t < steer+6 else 0
        env.skip = not env.full and t+1 not in frames
        if pilot is None:
            action = [1,0,pitch,yaw]
        else:
            # The visual options specify physical rate and cruise setpoints.
            request = [1.6,0.,pitch*650/420,yaw*820/440]
            action = pilot.command(obs["sensors"],request)
        obs, _, reached, _, info = env.step(action)
        closest = min(closest, info["distance"])
        t += 1
        if reached or info["hits"]:
            break
    assert abs(info["seconds"]-start-.05*t) < .0001
    return dict(eyes=eyes, sensors=aux, valid=valid, closest=closest,
                arrived=int(reached), contact=int(bool(info["hits"]) and not reached),
                steps=t, climb=climb, turn=turn)


def collect(env, seed, path):
    then = time.monotonic()
    # Replay both climbs and every turn. A pre-turn collision is terminal
    # for all three turns and cannot be affected by an unissued command.
    rows = []
    for c in range(2):
        first = trial(env, seed, c, 0)
        for turn in range(3):
            row = first if not turn or first["valid"]<8 else trial(env,seed,c,turn)
            if not np.allclose(first["sensors"][:8], row["sensors"][:8], atol=.002):
                raise RuntimeError(f"Nonrepeatable prefix {seed}, {c}, {turn}")
            rows.append(row)
    data = {k:np.stack([r[k] for r in rows]) for k in rows[0]}
    if not np.allclose(data["sensors"][:,:3],data["sensors"][0,:3],atol=.002):
        raise RuntimeError("Initial observation depends on future choice")
    tmp = path.with_suffix(".tmp")
    with tmp.open("wb") as f:
        np.savez(f, **data, seed=seed, full=env.full)
    tmp.replace(path)
    print(seed, "arrivals",data["arrived"], "contact",data["contact"],
          "min",np.round(data["closest"],2), "s",round(time.monotonic()-then,1),flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--count",type=int,default=60)
    ap.add_argument("--full",action="store_true")
    ap.add_argument("--verify",action="store_true")
    args=ap.parse_args()
    env=Study(args.full)
    try:
        if args.verify:
            for full in (False,True):
                env.full=full
                result=trial(env,20000,1,1)
                print("full",full,result["closest"],result["steps"],result["valid"],flush=True)
                if not full:
                    ref=result
                else:
                    np.testing.assert_allclose(ref["sensors"],result["sensors"],atol=.002)
                    assert ref["steps"]==result["steps"]
                    print("mean pixel difference",np.abs(ref["eyes"].astype(float)-result["eyes"]).mean())
        else:
            ROOT.mkdir(parents=True,exist_ok=True)
            for i in range(args.count):
                # Interleave training and held-out seeds without confounding coral type.
                seed=30000+i//5 if i%5==4 else 20000+i-i//5
                path=ROOT/f"{seed}.npz"
                if not path.exists():
                    collect(env,seed,path)
    finally:
        env.close()
