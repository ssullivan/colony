"""Replay the frozen Colony/Compass benchmark with only the standard library."""
import hashlib
import json
from pathlib import Path

SHA256 = "3148d0f9803b4ac8ec0d04696940d0a082f9ef42fa36f34231e333bddd0a2a3c"


def load(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA256:
        raise ValueError("Expected the original visibility-v78.json, including its final newline")
    return json.loads(raw)


def lessons(data, slow=False):
    """Yield (environment seed, stationary observations). Clear history between lessons."""
    for row in data["slowTraining" if slow else "training"]:
        yield row["seed"], tuple(row["sight"])


def swims(data):
    """Yield environment metadata and a replay function. Start each swim fresh."""
    for row in data["test"]:
        for name in ("clearing", "clouding"):
            yield row["seed"], name, _replay(row[name])


def _replay(water):
    warmup, sight = tuple(water["warmup"]), tuple(water["sight"])

    def run(observe_at_rest, move):
        for radius in warmup:
            observe_at_rest(radius)
        for ticks, radius in enumerate(sight, 1):
            if move(radius):
                return True, ticks
        return False, len(sight)

    return run


if __name__ == "__main__":
    import sys
    data = load(sys.argv[1] if len(sys.argv) > 1 else "visibility-v78.json")
    for seed, name, replay in swims(data):
        seen = []
        assert replay(seen.append, seen.append) == (False, 115)
        assert len(seen) == 119 and seen[4] == 40
        again = []
        arrived, ticks = replay(again.append, lambda radius: radius >= 64)
        assert arrived and seen[:4] == again
        assert ticks - 1 == next(t for t, r in enumerate(seen[4:]) if r >= 64)
        print(seed, name, "first clear index", ticks - 1)
