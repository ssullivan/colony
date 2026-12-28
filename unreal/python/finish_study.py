"""Wait for the 60-reef collector, then fit and evaluate without touching live PPO."""
from pathlib import Path
import subprocess
import sys
import time
from trials import ROOT


def run(*args):
    subprocess.run([sys.executable, "-u", str(Path(__file__).parent / args[0]), *args[1:]],
                   check=True)


if __name__ == "__main__":
    deadline = time.monotonic()+3600
    paths = [ROOT/f"{base+i}.npz" for base,n in ((20000,48),(30000,12)) for i in range(n)]
    print("Waiting for all 60 complete reefs",flush=True)
    while not all(p.exists() for p in paths):
        if time.monotonic()>deadline:
            raise TimeoutError("Check trials.py before resuming")
        time.sleep(5)
    run("study.py","--seed","42","--epochs","60","--standard-split")
    # Preselected matched pair, including fresh blind replays with full rendering.
    for name in ("B","F"):
        run("online_study.py",str(ROOT/"fit-48-12-42-60"/f"{name}.pt"))
    run("study.py","--seed","43","--epochs","60","--standard-split")
