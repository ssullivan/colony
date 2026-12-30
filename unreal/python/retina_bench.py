"""Isolated optical bench. Only explicitly requested snapshots read high-res data."""
import argparse
import json
import mmap
import re
import time
import subprocess
from dataclasses import asdict
from pathlib import Path
import numpy as np
import torch

from bridge import SIZE, Colony
from check_targets import panel
from projection import Vision, rectify, check_worker
from school import start


def vram():
    try:
        return int(subprocess.check_output(["nvidia-smi","--query-gpu=memory.used",
            "--format=csv,noheader,nounits"],text=True,timeout=5).splitlines()[0])
    except (OSError,ValueError,subprocess.SubprocessError):
        return None


def capture(folder, config, chart=True, steps=40, motion=False, main=False):
    before = vram()
    folder.mkdir(parents=True, exist_ok=False)
    slot = 9
    flags = ['-RetinaProfile', '-RetinaSnapshot='+str(folder.resolve())]
    if chart:
        flags.append('-RetinaChart')
        if motion:
            flags.append('-RetinaMotion')
    with mmap.mmap(-1, SIZE, tagname=r'Local\ColonySchoolV2_9') as mem:
        if mem[:4] == b'COL1':
            raise RuntimeError('Slot 9 busy')
        worker = start(slot, folder.resolve(), vision=config, extra_flags=flags,main_project=main)
        env = Colony(buffer=mem, timeout=180)
        try:
            deadline = time.monotonic()+300
            while not any(mem[4:8]):
                if worker.poll() is not None or time.monotonic()>deadline:
                    raise RuntimeError(f'Worker failed. Inspect {folder}')
                time.sleep(.1)
            env.panel = panel()
            initial, _ = env.reset(seed=42)
            check_worker(slot,config,folder/"worker-9.log")
            obs = initial
            frames = []
            for i in range(steps+6):
                if i == 6:
                    begin = time.perf_counter()
                obs, _, _, _, _ = env.step(np.zeros(4))
                frames.append(obs['eyes'])
            elapsed = time.perf_counter()-begin
            np.savez(folder/'pair.npz', eyes=initial['eyes'], optics=env.optics, gaze=env.eye_pose,
                     last=frames[-1], previous=frames[-2])
            during = vram()
            if motion:
                np.save(folder/'sequence.npy',np.stack(frames))
            timings = []
            for _ in range(30):
                t = time.perf_counter()
                rectify(obs['eyes'], config)
                timings.append(1000*(time.perf_counter()-t))
        finally:
            if env.last:
                env.panel = panel(stage=2)
                env.exchange([0.]*4)
            if worker.poll() is None and env.last:
                worker.wait(timeout=60)
    log = (folder/'worker-9.log').read_text(errors='replace')
    gpu = np.array(re.findall(r'RETINA_GPU (\d+) (\d+) (\d+) (\d+)', log), dtype=float)
    wall = np.array(re.findall(r'RETINA_WALL ([.\d]+)', log), dtype=float)
    result = dict(vision=asdict(config), motion=motion,vram_device_MiB=[before,during], steps=steps, steps_per_second=steps/elapsed,
                  rectification_ms=float(np.median(timings[2:])),
                  capture_wall_ms=float(np.median(wall[7:-1])),
                  gpu_us=np.median(gpu[7:-1, :3], axis=0).tolist() if len(gpu) else None,
                  srgb=int(gpu[-1, 3]) if len(gpu) else None,
                  stereo_color_MiB=8*config.source**2/2**20,
                  temporal_mae=float(np.abs(frames[-1].astype(float)-frames[-2]).mean()))
    (folder/'stats.json').write_text(json.dumps(result, indent=2))
    print(folder, result, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('--sizes', type=int, nargs='+', default=[0, 512, 1024, 2048])
    parser.add_argument('--scale', type=float, default=.25)
    parser.add_argument('--power', type=float, default=3.)
    parser.add_argument('--reef', action='store_true')
    parser.add_argument('--motion',action='store_true')
    parser.add_argument('--main',action='store_true')
    args = parser.parse_args()
    if args.motion and args.reef:
        parser.error("Use --motion on the optical chart only")
    torch.set_num_threads(1)
    for size in args.sizes:
        cfg = Vision('warped','uniform',size,args.scale,args.power) if size else Vision()
        capture(args.folder/str(size), cfg, not args.reef, motion=args.motion,main=args.main)
