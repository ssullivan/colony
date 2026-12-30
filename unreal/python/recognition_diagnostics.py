"""Offline checks of the actual stereo captures. No weights or model training."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from recognition_design import NAMES, structures


def edges(left, mask):
    """Pool absolute differences only across horizontal and vertical mask boundaries."""
    signal = left.astype(np.int16)
    return np.concatenate([np.abs(np.diff(signal, axis=a))[np.diff(mask.astype(bool), axis=a)]
                           for a in (-1, -2)])


def contrast(folder):
    rows = {}
    for k, name in enumerate(NAMES):
        split = "val" if k in (6, 7) else "test"
        values = {165: [], 265: []}
        for i, kind, partition in structures():
            if kind != k or partition != split:
                continue
            with np.load(folder/f"object-{k}-{i}.npz") as d:
                masks = np.unpackbits(d["visible"], axis=-1)
                left = d["eyes"][:, 0]
                for r, samples in values.items():
                    use = d["meta"][:, 3] == r
                    samples.append(edges(left[use], masks[use]))
        rows[name] = {"split": split}
        for r, samples in values.items():
            raw = np.concatenate(samples)
            rows[name][r] = dict(pairs=len(raw), median=float(np.median(raw)),
                                 weak_fraction=float(np.mean(raw <= 5)))
    return rows


def sheet(folder, dest, identity):
    kinds = [k for i, k, _ in structures() if i == identity]
    if not kinds:
        raise ValueError("Use an expanded identity from 10 to 25")
    tile = 176
    im = Image.new("RGB", (946, 108+184*len(kinds)), "#081e26")
    draw = ImageDraw.Draw(im)
    bold = ImageFont.truetype("segoeuib.ttf", 19)
    body = ImageFont.truetype("segoeui.ttf", 16)
    draw.text((18, 14), "COLONY    /    Reef recognition     •     Left eye", font=bold, fill="#85ecd9")
    for j, k in enumerate(kinds):
        with np.load(folder/f"object-{k}-{identity}.npz") as d:
            top = 96+j*184
            draw.text((18, top+54), NAMES[k], font=bold, fill="#eef7fa")
            role = "Known class" if k < 5 else "Auxiliary negative" if k in (6, 7) else "Unseen family"
            draw.text((18, top+84), role, font=body, fill="#9bb7c2")
            frames = d["eyes"][:, 0]
            for c, n in enumerate([0, 6, 13, 20]):
                x = 207+c*184
                if j == 0:
                    _, yaw, pitch, cm = d["meta"][n, :4]
                    draw.text((x, 48), f"{cm/100:.2f} m", font=body, fill="#9bb7c2")
                    draw.text((x, 68), f"Yaw {yaw:g}°   Tilt {pitch:g}°", font=body, fill="#eef7fa")
                im.paste(Image.fromarray(frames[n]).resize((tile, tile)), (x, top))
    im.save(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("dest", type=Path)
    parser.add_argument("--identity", type=int, default=22)
    parser.add_argument("--contrast", action="store_true")
    args = parser.parse_args()
    sheet(args.folder, args.dest, args.identity)
    if args.contrast:
        args.dest.with_suffix(".json").write_text(json.dumps(contrast(args.folder), indent=2))
