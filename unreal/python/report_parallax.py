"""Replay static-scene parallax offline. Render labels are used only after prediction."""
from pathlib import Path
import argparse
import base64
import json
import time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import torch
from binocular import Rig
from parallax import refine
from report_stereo import DEPTH, QUALITY, palette, png


def metrics(z,f,w,t,lo=0,hi=8):
    eligible = (t>lo)&(t<=hi)
    valid = eligible&(z>0)
    used = valid&(w>0)
    def errors(mask):
        if not mask.any():
            return None
        a,b = [abs(x[mask]-t[mask]) for x in (z,f)]
        return dict(n=int(mask.sum()),before=float(np.median(a)),after=float(np.median(b)),
                    p90_before=float(np.percentile(a,90)),p90_after=float(np.percentile(b,90)),
                    improved=float((b<a).mean()),worse=float((b>a).mean()))
    return dict(eligible=int(eligible.sum()),all=errors(valid),refined=errors(used))


def maps(previous,eyes,z,c,f,w,t):
    images = [Image.fromarray(img) for img in (previous,*eyes)]
    for a,colors in [(z/8,DEPTH),(f/8,DEPTH),(c,QUALITY)]:
        rgb = palette(a,colors)
        rgb[z==0] = 0
        images.append(Image.fromarray(rgb))
    change = abs(z-t)-abs(f-t)
    rgb = np.zeros((*z.shape,3),np.uint8)
    rgb[(w>0)&(change>0)] = [53,214,181]
    rgb[(w>0)&(change<0)] = [255,133,80]
    images.append(Image.fromarray(rgb))
    return images


def preview(images,output):
    page = Image.new("RGB",(1380,556),"#0b1925")
    d = ImageDraw.Draw(page)
    def label(x,y,s,size=18,bold=False,color="#d7eaf4"):
        font = ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        d.text((x,y),s,font=font,fill=color)
    label(28,18,"Motion parallax    /    Turning swim",32,True)
    label(29,68,"Reef 01     |     Two views 350 ms apart     |     Color shows estimated depth along the current left eye",19)
    for i,(title,im) in enumerate(zip(["Current left eye","Stereo alone","Stereo + motion","Effect of motion"],[images[k] for k in (1,3,4,6)])):
        x = 30+i*334
        label(x,114,title,21,True)
        page.paste(im.resize((316,316),Image.Resampling.NEAREST),(x,153))
    label(30,490,"Black means unknown or unchanged.",16)
    page.paste(Image.fromarray(np.tile(palette(np.linspace(0,1,649),DEPTH)[None],(10,1,1))),(364,492))
    label(364,508,"0 m",16)
    label(662,508,"4 m",16)
    label(972,508,"8+ m",16)
    label(1032,485,"Closer to reference",17,True,"#35d6b5")
    label(1032,510,"Farther from reference",17,True,"#ff8550")
    page.save(output)


def render(folder,out):
    torch.set_num_threads(3)
    out.parent.mkdir(parents=True,exist_ok=True)
    frames,records,elapsed = [],[],[]
    for i in range(6):
        for j in range(3):
            with np.load(folder/f"swim-{i}-{j}.npz") as row:
                eyes,previous = row["eyes"],row["previous"]
                start = time.perf_counter()
                z,c,f,w,length = refine(eyes,previous,row["sensors"],row["poses"],Rig(*row["optics"]))
                elapsed.append(time.perf_counter()-start)
                truth = row["truth"]
            records.append(np.stack([z,f,w,truth]))
            stats = metrics(z,f,w,truth)
            images = maps(previous,eyes,z,c,f,w,truth)
            if i==0 and j==2:
                preview(images,out.with_suffix(".png"))
            raw = np.stack([z,c,f,w,truth]).clip(0,65).astype(float)
            frames.append(dict(images=list(map(png,images)),stats=stats,length=float(length),
                               data=base64.b64encode(np.rint(raw*1000).astype("<u2").tobytes()).decode()))
    data = np.stack(records).reshape(6,3,4,-1)
    report = {}
    for name,indices in [("controls",[0]),("forward",[1]),("turn",[2]),("swimming",[1,2])]:
        values = data[:,indices].transpose(2,0,1,3).reshape(4,-1)
        report[name] = {f"{lo}-{hi}":metrics(*values,lo,hi)
                        for lo,hi in [(0,4),(4,8),(0,8),(8,100)]}
        print(name,report[name]["0-8"])
    report["median_swim_ms"] = float(np.median(np.reshape(elapsed,(6,3))[:,1:])*1000)
    out.with_suffix(".json").write_text(json.dumps(report,indent=2))
    template = Path(__file__).with_name("parallax.html").read_text(encoding="utf8")
    out.with_suffix(".html").write_text(template.replace("/*DATA*/",json.dumps(frames)),encoding="utf8")


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    render(args.folder,args.output)
