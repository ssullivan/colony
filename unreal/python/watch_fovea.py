"""Follow one paired training log without connecting to Unreal."""
import argparse
from collections import deque
import json
from pathlib import Path
from statistics import mean
import time
from math import degrees


def follow(path,once):
    choices = deque(maxlen=500)
    losses = deque(maxlen=250)
    last = None
    with path.open() as log:
        while True:
            start = log.tell()
            line = log.readline()
            if line.endswith("\n"):
                row = json.loads(line)
                if row["control_plan"] is None:
                    raise ValueError("Select a --foveated run")
                if last is None:
                    clean,finished = row["arrivals"],row["completed"]
                if last is not None and row["updates"]!=last["updates"]:
                    losses.append((row["loss"],row["control_loss"]))
                choices.extend(x!=y for x,y in zip(row["plan"],row["control_plan"]))
                last = row
                continue
            # A writer may have flushed only part of a JSON line.
            log.seek(start)
            if last:
                print(f'{last["samples"]:,} samples   {last["updates"]:,} updates   '
                      f'clean this run {last["arrivals"]-clean}/{last["completed"]-finished}   '
                      f'plan disagreement {mean(choices):.1%}',flush=True)
                if last.get("attention"):
                    path_n,target_n = last["attention_updates"]
                    print(f'  Gaze mode {last["attention"][0]}   training decisions'
                          f'   path {path_n}   target {target_n}',flush=True)
                if last.get("eye_pose"):
                    yaw,pitch = last["eye_pose"][0]
                    a,b = last["eye_command"][0]
                    print(f'  Eye angles in degrees   yaw {yaw:+.2f}   pitch {pitch:+.2f}'
                          f'   next command ({a:+.2f}, {b:+.2f})',flush=True)
                if last.get("object_memory"):
                    for i,(yaw,pitch,_,_,confidence,age,_) in enumerate(last["object_memory"]):
                        if confidence <= .15:
                            print(f'  Fish {i}   no reliable track',flush=True)
                            continue
                        source = f'memory {age*1.2:.2f}s' if age else 'sighting'
                        print(f'  Fish {i}   {source}   confidence {confidence:.2f}'
                              f'   bearing ({degrees(yaw):+.1f}, {degrees(pitch):+.1f}) deg',flush=True)
                if last.get("guidance"):
                    for i,(pitch,yaw) in enumerate(last["guidance"]):
                        print(f"  Fish {i}   visual steering (deg/s)   "
                              f"pitch {degrees(pitch):+.1f}   yaw {degrees(yaw):+.1f}",flush=True)
                if losses:
                    a,b = map(mean,zip(*losses))
                    print(f'  Mean training loss over {len(losses)} batches   '
                          f'foveated {a:.5f}   32x32 {b:.5f}',flush=True)
            if once:
                return
            time.sleep(10)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("run",type=Path)
    p.add_argument("--once",action="store_true")
    args = p.parse_args()
    try:
        follow(args.run/"metrics.jsonl",args.once)
    except KeyboardInterrupt:
        pass
