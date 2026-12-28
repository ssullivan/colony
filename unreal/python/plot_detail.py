"""Render paired vision diagnostics on the reserved reef recordings."""
import argparse
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import torch
from fit_detail import read_pair,measure
from gaze import restore_gaze,X,Y


def point(w):
    xy = torch.stack([(w*axis).sum()/w.sum() for axis in (X,Y)])
    return (int((1+xy[0])*80),int((1-xy[1])*80))


@torch.no_grad()
def chart(folder,output,training):
    paths = sorted(folder.glob("*.npz"))[training:]
    models = [restore_gaze(dict(gaze=torch.load(folder/f"gaze-{kind}.pt",map_location="cpu",weights_only=True)))
              for kind in ("coarse","detail")]
    data = []
    for path in paths:
        x,d,y,empty = read_pair(path)
        scores = [measure(model,(x,d,y,empty))[1] for model in models]
        # Middle supported frame, chosen without consulting either detector.
        valid = torch.where(y[len(x)//2:].any((1,2)))[0]
        if not len(valid):
            continue
        i = len(x)//2 + int(valid[len(valid)//2])
        dots = []
        for model in models:
            weights = (model(x[i:i+1],d[i:i+1])[0].sigmoid()-.77).relu()
            dots.append(point(weights) if weights.sum()>1.575 else None)
        data.append((path.stem, x[i,0], point(y[i]),dots,scores))
    img = Image.new("RGB",(1200,220+187*((len(data)+1)//2)),"#eff4f8")
    pen = ImageDraw.Draw(img)
    colors = ["#d05219","#046c75"]
    def label(x,y,value,size=19,bold=False,color="#183440"):
        pen.text((x,y),value,font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=color)
    label(36,22,"Where the fish sees a patterned target",34,True)
    label(36,79,"Bars show the share of supported frames localized within 8 degrees of the optical reference.",21)
    label(36,124,"White ring = optical reference",17)
    label(344,124,"Orange dot = coarse input",17,True,colors[0])
    label(633,124,"Teal dot = finer input",17,True,colors[1])
    label(882,124,"No dot = no detection",17)
    for n,(seed,view,ref,dots,scores) in enumerate(data):
        left,top = 32+572*(n%2),172+187*(n//2)
        pen.rounded_rectangle((left,top,left+556,top+176),12,fill="white")
        tile = Image.fromarray((view*255).byte().numpy()).resize((160,160),Image.Resampling.NEAREST).convert("RGB")
        marks = ImageDraw.Draw(tile)
        a,b = ref
        marks.ellipse((a-13,b-13,a+13,b+13),outline="black",width=4)
        marks.ellipse((a-12,b-12,a+12,b+12),outline="white",width=2)
        for j,dot in enumerate(dots):
            if dot is None:
                continue
            a,b = dot
            r = 7-3*j
            marks.ellipse((a-r,b-r,a+r,b+r),fill=colors[j],outline="white")
        img.paste(tile,(left+8,top+8))
        label(left+190,top+18,f"Reef {seed}",20,True)
        for j,s in enumerate(scores):
            y = top+68+46*j
            rate = int(s[2])/int(s[0])
            pen.rectangle((left+190,y,left+429,y+17),fill="#e7edf2")
            if rate:
                pen.rectangle((left+190,y,left+190+239*rate,y+17),fill=colors[j])
            label(left+448,y-6,f"{int(s[2])} / {int(s[0])}",19,True,colors[j])
    label(34,img.height-37,"Each thumbnail shows the middle supported frame on the left camera's 32 x 32 grid. Both models use stereo input.",17)
    img.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--training",type=int,default=8)
    torch.set_num_threads(1)
    chart(**vars(p.parse_args()))
