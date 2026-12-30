"""Export matched surface conditions as color and sensor contact sheets."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from recognition_design import NAMES
from reef_materials import CONDITIONS, render


def sheet(folder, dest, rows):
    tile, stride = 232, 240
    font = ImageFont.truetype("segoeui.ttf", 16)
    bold = ImageFont.truetype("segoeuib.ttf", 20)
    canvases = []
    for header in ("Color view   /   before sensor gain", "Fish vision   /   8-bit monochrome"):
        image = Image.new("RGB", (1140, 112+len(rows)*stride), "#061c24")
        draw = ImageDraw.Draw(image)
        draw.text((19, 18), "COLONY     /     " + header, font=bold, fill="#80efdb")
        for c, title in enumerate(CONDITIONS):
            draw.text((176+c*stride, 62), title, font=bold, fill="#f0f7f9")
        canvases.append((image, draw))
    for j, (k, i, n) in enumerate(rows):
        top = 98+j*stride
        with np.load(folder/f"surface-{k}-{i}-0.npz") as d:
            _, yaw, pitch, cm = d["meta"][n, :4]
            for image, draw in canvases:
                draw.text((17, top+63), NAMES[k], font=bold, fill="#edf6f7")
                draw.text((17, top+98), f"{cm/100:.2f} m\nYaw {yaw:g}°\nTilt {pitch:g}°",
                          font=font, fill="#a0bcc5", spacing=6)
            for c, (rgb, g8, masks) in enumerate(render(d, k, i)):
                y, x = np.nonzero(masks[n])
                side = min(256, int(max(np.ptp(x), np.ptp(y))*1.32))
                a, b = (int(np.clip((v.min()+v.max()-side)/2, 0, 256-side)) for v in (x, y))
                for (image, draw), src in zip(canvases, (rgb, g8)):
                    patch = Image.fromarray(src[n, b:b+side, a:a+side])
                    image.paste(patch.resize((tile, tile), Image.Resampling.LANCZOS), (176+c*stride, top))
    for name, (image, _) in zip(("color", "sensor"), canvases):
        image.save(dest.with_name(dest.name+"-"+name+".png"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("dest", type=Path)
    args = parser.parse_args()
    sheet(args.folder, args.dest, [(0, 22, 0), (1, 23, 0), (2, 24, 0), (4, 25, 0)])
    sheet(args.folder, args.dest.with_name(args.dest.name+"-unknown"),
          [(5, 23, 0), (8, 22, 1), (9, 24, 0)])
