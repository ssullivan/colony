"""Show a matched climb and per-reef outcomes. No policy access to scoring labels."""
from pathlib import Path
import argparse
import json
from PIL import Image,ImageDraw,ImageFont
import numpy as np
from score_reacquire import comparison


def render(paths,out,retry=None):
    groups = comparison(paths,retry)
    common = [s for s in sorted(groups[0]) if all(g[s]["eligible"] for g in groups)]
    if not common:
        raise ValueError("No common sighting-loss pair")
    seed = common[0]
    result = groups[-1][seed]
    path = next(p for p in paths[-1].glob("gaze-*.json") if json.loads(p.read_text())["seed"]==seed)
    frames = np.load(path.with_suffix(".npy"),mmap_mode="r")
    rows = json.loads(path.read_text())["diagnostic"]
    canvas = Image.new("RGB",(1230,930),"#0a1926")
    draw = ImageDraw.Draw(canvas)
    white,gray,green,orange = "#edf7fa","#a9c7d7","#52d9bc","#ffae78"
    def text(x,y,s,size=18,color=white,bold=False):
        draw.text((x,y),s,font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=color)
    text(38,20,"Finding the sphere after a climb",33,white,True)
    text(39,75,f"Left eye    /    First eligible reef {seed}    /    Final checkpoint    /    20 simulated frames per second",18,gray)
    last = result["end"] if result["end"] is not None else result["start"]+12
    for j,(tick,title) in enumerate([(5,"Approach"),(45,"Climb"),(result["start"],"Back in view"),(last,"Confirmed" if result["end"] else "Searching")]):
        x = 40+292*j
        text(x,125,title,20,white,True)
        text(x+200,128,f"{tick*.05:.2f} s",17,gray)
        canvas.paste(Image.fromarray(frames[tick,0]).resize((274,274)),(x,166))
        if j==3 and rows[tick].get("confirmed"):
            u,v = rows[tick]["confirmed"]
            a,b = x+u*274/256,166+v*274/256
            draw.ellipse((a-21,b-21,a+21,b+21),outline=green,width=2)
    text(40,468,"Time to confirm after the sphere returns to view",23,white,True)
    text(40,510,"Two correct sightings within three frames. A dash means the initial sighting or subsequent loss was unverified.",17,gray)
    for x,title in zip([40,266,535,845],["Reef seed","Current fish","Recognition only","Recognition + training"]):
        text(x,558,title,19,gray,True)
    for i,s in enumerate(sorted(groups[0])):
        y = 600+i*38
        draw.line((39,y-6,1188,y-6),fill="#294052")
        text(40,y,str(s))
        for x,g in zip([266,535,845],groups):
            row = g[s]
            label = ("-" if not row["eligible"] else "Not found" if row["delay"] is None else f'{50*row["delay"]} ms')
            text(x,y,label,18,gray if label=="-" else orange if label=="Not found" else green,True)
    canvas.save(out)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("paths",type=Path,nargs=3)
    p.add_argument("out",type=Path)
    p.add_argument("--retry",type=Path)
    render(**vars(p.parse_args()))
