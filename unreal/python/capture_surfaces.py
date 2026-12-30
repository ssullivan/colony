"""Record Unreal lighting, geometry and the unmodified G8 left-eye control."""
import argparse
import mmap
from pathlib import Path

import numpy as np

from bridge import Colony, SIZE, U32
from capture_recognition import panel
from recognition_design import structures
from school import ROOT, start


def fresh_rows(band):
    # Each pose has identical context across all identities. Rotate light and fog
    # separately in the far band. Final query is opposite the frontal reference.
    near = [(0, 0), (120, 0), (240, 0), (45, 45), (310, -50), (90, 0), (180, 0), (270, 0)]
    far = [(12, 0), (42, 15), (76, -30), (95, 0), (128, 60), (155, -45), (168, 12), (180, 0)]
    return np.array([[972000+band*100+j, yaw, pitch, 265 if band else 165,
                      (j*11)%29-14, (j*17)%27-13, 100, 0]
                     for j, (yaw, pitch) in enumerate(far if band else near)], dtype=float)


def capture(folder, fresh=False):
    folder.mkdir(parents=True, exist_ok=True)
    saved = ROOT.parent/"Local/SchoolV2/Saved"
    with mmap.mmap(-1, SIZE, tagname=r"Local\ColonySchoolV2_9") as mem:
        if mem[:4] == b"COL1":
            raise RuntimeError("Slot 9 in use")
        proc = start(9, folder.resolve(), calibrate=True, stereo=True, recognition=True, surface=True, identity_study=fresh)
        env = Colony(buffer=mem, timeout=420)
        try:
            env.read()
            specimens = ([(i, k, "fresh") for i in range(30, 34) for k in (0, 1, 2, 3, 4, 5, 8, 9)]
                         if fresh else list(structures()))
            # For the fresh panel a pose determines the background. Reuse
            # its lighting and geometry across every specimen before advancing.
            for band in range(2):
                pending = {}
                for i, k, split in specimens:
                    dest = folder/f"surface-{k}-{i}-{band}.npz"
                    if dest.exists():
                        continue
                    if fresh:
                        rows = fresh_rows(band)
                    else:
                        with np.load(ROOT/f"runs/recognition-expanded/object-{k}-{i}.npz") as old:
                            indices = np.array([0, 2, 4, 6, 8, 11, 13, 15])+band*16
                            rows = old["meta"][indices].copy()
                    pending[i, k] = (dest, split, rows, [], [], [], [])
                jobs = [(i, k, n) for i, k in pending for n in range(8)]
                if fresh:
                    jobs.sort(key=lambda job: job[2])
                for i, k, n in jobs:
                    dest, split, rows, frames, masks, colors, points = pending[i, k]
                    row = rows[n]
                    seed, yaw, pitch, distance, y, z, exp, _ = row
                    env.panel = panel(k, i, yaw, pitch, distance, int(y), int(z), int(exp))
                    obs, _ = env.reset(seed=int(seed))
                    raw = (saved/"RecognitionMask.bin").read_bytes()
                    surf = (saved/"RecognitionSurface.bin").read_bytes()
                    if not U32.unpack_from(raw) == U32.unpack_from(surf) == U32.unpack_from(mem, 136):
                        raise ValueError("Stale surface data")
                    mask = np.frombuffer(raw, np.uint8, offset=4).reshape(256, 256)
                    rgba = np.frombuffer(surf, np.uint8, 256*256*4, 4).reshape(256, 256, 4)
                    xyz = np.frombuffer(surf, "<f4", offset=4+256*256*4).reshape(-1, 3)
                    if len(xyz) != mask.sum() or not np.isfinite(xyz).all() or np.abs(xyz).max() > 145:
                        raise ValueError(f"Invalid local coordinates {k} {i} {np.abs(xyz).max()}")
                    row[-1] = len(xyz)
                    frames.append(obs["eyes"][0].copy())
                    colors.append(rgba[:, :, 2::-1].copy())
                    points.append(xyz)
                    masks.append(mask)
                    if n == 7:
                        with dest.with_suffix(".tmp").open("wb") as f:
                            np.savez(f, gray=frames, rgb=colors, xyz=np.concatenate(points),
                                     masks=np.packbits(masks, axis=-1), meta=rows, split=split)
                        dest.with_suffix(".tmp").replace(dest)
                        print(split, i, band, k, "views", len(rows), flush=True)
        finally:
            if env.last:
                env.panel = panel(0, 0, 0, 0, 155, 0, 0, 100, stage=2)
                env.timeout = 10
                env.exchange([0.]*4)
            proc.wait(timeout=40)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--fresh", action="store_true")
    capture(**vars(parser.parse_args()))
