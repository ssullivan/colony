"""Exercise contact and reset in a default -Lockstep session."""
from bridge import Colony

env = Colony(timeout=30)
try:
    for seed in (42, 43):
        _, info = env.reset(seed=seed)
        assert info["hits"] == 0
        for step in range(110):
            previous = info
            _, reward, done, _, info = env.step([1, 0, 0, 0])
            if info["hits"]:
                print(seed, step+1, info, reward, flush=True)
                assert not done and info["distance"] > 2
                assert abs(reward - (previous["distance"] - info["distance"] - .2)) < 1e-5
                break
        else:
            raise AssertionError(f"No coral contact on seed {seed}")
        for _ in range(15):
            _, _, done, _, info = env.step([1, 0, 0, 0])
        print("After pushing", info, flush=True)
        assert info["distance"] > 1.8
        for _ in range(55):
            _, _, done, _, info = env.step([1, 0, 0, 0])
            assert not done, ("straight shortcut",seed,info)
        print("Straight", seed,info,flush=True)
    # Feasibility check only. This open-loop maneuver does not train a policy.
    for seed in (42, 43):
        env.reset(seed=seed)
        for step in range(200):
            pitch = 1 if step < 13 else -1 if 67 <= step < 93 else 0
            obs, _, done, _, info = env.step([1, 0, pitch, 0])
            if done:
                break
            assert not info["hits"], (seed, step, info)
        print("Detour", seed, step+1, info, flush=True)
        assert done, (seed, info)
finally:
    env.close()
