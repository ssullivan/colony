"""Latency and classification summary from the two distinct Unreal experiments."""
import argparse
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont


def render(scores,loop,out):
    report = json.loads(scores.read_text())
    trials = [json.loads(path.read_text())["diagnostic"] for path in sorted(loop.glob("gaze-*-learned.json"))]
    rows = [row for trial in trials for row in trial]
    page = Image.new("RGB",(1170,678),"#0d1c29")
    draw = ImageDraw.Draw(page)
    white,gray,green,blue,orange = "#eef7fd","#a9c4d6","#55d7ba","#83b8ff","#ffa56e"
    def label(x,y,s,size=18,color=white,bold=False):
        draw.text((x,y),s,font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=color)
    label(43,23,"Can the fish decide in 50 ms?",32,white,True)
    label(44,80,f"{len(trials)} free swims    /    {len(rows)} decisions    /    Vertical lines separate swims",19,gray)
    for ms in range(0,121,20):
        y = 370-2*ms
        draw.line((94,y,1125,y),fill="#284356")
        label(44,y-13,str(ms),16,gray)
    x = 94
    for trial in trials:
        for key,color in [("cycle_ms",blue),("control_ms",green)]:
            points = [(x+i*1030/len(rows),370-2*row[key]) for i,row in enumerate(trial)]
            draw.line(points,fill=color,width=1)
        draw.line((x,130,x,370),fill="#748998")
        x += len(trial)*1030/len(rows)
    draw.line((94,270,1125,270),fill=orange,width=2)
    label(45,389,"Sensor to command",18,green,True)
    label(287,389,"Including Unreal step",18,blue,True)
    label(548,389,"50 ms deadline",18,orange,True)
    label(44,448,"Separate motion test    /    18 short swims",24,white,True)
    for i,(state,description) in enumerate([("still","Stationary"),("left","Moving left"),("right","Moving right")]):
        y = 510+i*43
        counts = report["confusion"][state]
        n = sum(counts.values())
        good = counts[state]
        unknown = counts["unknown"]
        label(45,y-6,description)
        draw.rectangle((215,y,750,y+16),fill=orange)
        draw.rectangle((215,y,215+535*good/n,y+16),fill=green)
        label(780,y-6,f"{good} correct",18,green)
        label(925,y-6,f"{unknown} unknown",18,orange)
    page.save(out)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    for name in ("scores","loop","out"):
        p.add_argument(name,type=Path)
    render(**vars(p.parse_args()))
