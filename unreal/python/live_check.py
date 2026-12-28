"""Run against an idle Colony -Lockstep instance. This takes motor control."""
from pathlib import Path
import numpy as np
from bridge import Colony

env = Colony(timeout=30)
try:
    obs, info = env.reset(seed=42)
    initial = info["distance"]
    for _ in range(8):
        obs, _, _, _, info = env.step([0,0,0,0])
    eyes = obs["eyes"]
    print("G8 ranges", [(int(a.min()), int(a.max())) for a in eyes],
          "different pixels", np.count_nonzero(eyes[0]!=eyes[1]), flush=True)
    assert eyes.nbytes == 131072 and all(a.std()>1 for a in eyes)
    assert (eyes[0]!=eyes[1]).any()
    Path("Saved/test.g8").write_bytes(eyes.tobytes())
    dt = []
    for _ in range(35):
        previous = info
        obs, _, _, _, info = env.step([1,0,0,0])
        dt.append(info["seconds"]-previous["seconds"])
        assert env.observation_space.contains(obs)
        assert info["seq"] == previous["seq"]+2
    print("range",initial,info,"dt",min(dt),max(dt),"sensors",obs["sensors"])
    assert info["distance"] < initial-0.5 and obs["sensors"][11]>.95
    assert np.allclose(dt,.05,atol=.0001)
    obs, again = env.reset(seed=43)
    assert again["episode"]==info["episode"]+1 and abs(again["distance"]-7)<.1
finally:
    env.close()
