"""Diagnostic grid of the recorded 8-bit left exposures and their binary labels."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont


def sheet(folder,out,identity=0):
    files = sorted(folder.glob(f"object-*-{identity}.npz"))
    if not files:
        raise ValueError("No specimens captured")
    tile = 176
    image = Image.new("RGB",(4*tile+218,66+len(files)*(tile+8)),"#071b24")
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype("segoeui.ttf",16)
    bold = ImageFont.truetype("segoeuib.ttf",19)
    draw.text((17,18),"Colony   /   Recognition pilot",font=bold,fill="#80efdb")
    draw.text((415,20),"Left eye       /       visible mask       /       two angles",font=font,fill="#d0e7eb")
    for j,p in enumerate(files):
        with np.load(p) as a:
            label = ["Branching coral","Plate coral","Sea fan","Boulder","Rock arch","Tube cluster"][int(a["kind"])]
            meta = a["meta"]
            eye = a["eyes"][:,0]
            masks = np.unpackbits(a["visible"],axis=-1)*255
            top = 60+j*(tile+8)
            draw.text((18,top+54),label,font=bold,fill="#e6f3f6")
            draw.text((18,top+86),"0° and 90°",font=font,fill="#9ab9c4")
            for k,angle in enumerate([0,90]):
                i = np.flatnonzero((meta[:,1]==angle)&(meta[:,2]==0))[0]
                for l,src in enumerate([eye,masks]):
                    image.paste(Image.fromarray(src[i]).resize((tile,tile)),(190+(2*k+l)*(tile+5),top))
    image.save(out)


if __name__=="__main__":
    sheet(Path(sys.argv[1]),Path(sys.argv[2]),int(sys.argv[3]) if len(sys.argv)>3 else 0)
