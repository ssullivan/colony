"""Passive recorder. Never sends actions or writes to the live training bus."""
import argparse
import mmap
from pathlib import Path
import struct
import time
import numpy as np
from bridge import SIZE, NAME, U32


def read_frame(mem):
    seq = U32.unpack_from(mem, 4)[0]
    if not seq or seq & 1:
        return
    data = mem[:]
    if seq != U32.unpack_from(mem, 4)[0] or data[:4] != b"COL1":
        return
    ack = U32.unpack_from(data, 136)[0]
    if ack != U32.unpack_from(data, 96)[0] or ack != U32.unpack_from(mem, 96)[0]:
        return
    return data


def save(folder, frames):
    raw = np.frombuffer(b"".join(frames), dtype=np.uint8).reshape(-1, SIZE)
    def field(start, count=1, dtype="<u4"):
        return raw[:, start:start+4*count].view(dtype).reshape(len(raw), count)
    # Keep truth in separate named arrays. Training inputs are eyes and sensors.
    seq = field(4).flatten()
    path = folder / f"{seq[0]:09d}.npz"
    tmp = path.with_suffix(".tmp")
    with tmp.open("wb") as out:
        np.savez(out, seq=seq, episode=field(140).flatten(), reset=field(116).flatten(),
                 seed=field(120).flatten(), ack=field(136).flatten(),
                 eyes=raw[:, 256:].reshape(-1,2,256,256), sensors=field(16,15,"<f4"),
                 action=field(100,4,"<f4"), distance=field(128,1,"<f4").flatten(),
                 hits=field(132).flatten())
    tmp.replace(path)
    print(path.name, len(frames), int(seq[-1]), flush=True)


def collect(folder, limit):
    folder.mkdir(parents=True, exist_ok=False)
    frames = []
    last = 0
    with mmap.mmap(-1,SIZE,tagname=NAME,access=mmap.ACCESS_READ) as mem:
        if mem[76:80] != b"TRN1":
            raise RuntimeError("Expected live watch training")
        try:
            while mem[:4] == b"COL1" and U32.unpack_from(mem,144)[0] != 2 and limit:
                current = U32.unpack_from(mem,4)[0]
                if current == last or current & 1:
                    time.sleep(.002)
                    continue
                data = read_frame(mem)
                if data is None:
                    time.sleep(.001)
                    continue
                last = U32.unpack_from(data,4)[0]
                frames.append(data)
                limit -= 1
                if len(frames) == 256:
                    save(folder,frames)
                    frames.clear()
        finally:
            if frames:
                save(folder,frames)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("--limit",type=int,default=40000)
    args=parser.parse_args()
    collect(args.folder,args.limit)
