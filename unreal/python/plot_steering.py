"""Retrospective paired closest-approach plots for the steering trials."""
import argparse
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from compare_swims import read,compare


def plot(baseline,candidate,before,after,output):
    a,b = read(baseline),read(candidate)
    compare(a,b,6)
    ink,slate,red,blue = "#132e40","#4b6273","#c35422","#006d86"
    paper = Image.new("RGB",(1220,968),"#f5f8fa")
    d = ImageDraw.Draw(paper)
    def label(x,y,s,size=18,color=ink,bold=False):
        font = ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        d.text((x,y),s,fill=color,font=font)
    label(44,22,"How close did the fish get?",38,bold=True)
    label(45,83,"Distance to moving target in metres   /   20 sensor frames per simulated second",21,slate)
    for j,(s,c) in enumerate([("Original route",blue),("Visual steering",red),("Extra steering active","#8663ab")]):
        x = 46+240*j
        d.line((x,143,x+36,143),fill=c,width=5)
        label(x+47,128,s,19,c,True)
    label(795,128,"Arrival threshold    0.60 m",19,slate)
    records = [{v["seed"]:v for v in (json.loads(p.read_text()) for p in run.glob("gaze-*-learned.json"))}
               for run in (before,after)]
    for i,seed in enumerate(a):
        x,y = 39+580*(i%2),182+257*(i//2)
        d.rounded_rectangle((x,y,x+561,y+239),14,fill="white",outline="#d4dee4")
        title = "Sphere" if not a[seed]["task"][2] else "Patterned target"
        label(x+20,y+10,f"{i+1}   {title}     /     Reef {seed}",19,bold=True)
        for j,(table,c) in enumerate([(a,blue),(b,red)]):
            row = table[seed]
            status = "reached" if row["arrival"] else "missed"
            note = "  + contact" if row["hits"] else ""
            label(x+20+267*j,y+43,f'{row["closest"]:.3f} m   {status}{note}',16,c,True)
        # Zoom into the last part of the approach and share scales.
        def xy(t,m):
            return x+48+(t-80)*3.6,y+198-min(m,4)*29
        for h in (4,2,.6):
            left,top = xy(80,h)
            d.line((left,top,x+534,top),fill="#c5d1d7" if h!=.6 else "#82ac86",width=2)
            label(x+10,top-11,str(h),15,slate)
        for t in (80,120,160,200):
            label(xy(t,0)[0]-8,y+210,f"{t/20:g}s",15,slate)
        for j,(table,c) in enumerate([(a,blue),(b,red)]):
            data = records[j][seed]["diagnostic"]
            pts = []
            for t,r in enumerate(data):
                if 80<=t<=215:
                    pts.append(xy(t,r["distance"]))
                    if any(abs(z)>.001 for z in r.get("guidance",[])):
                        u,v = xy(t,0)
                        d.line((u,v+6,u+4,v+6),fill="#8663ab",width=4)
            if len(data)<=215 and table[seed]["arrival"]:
                pts.append(xy(len(data),table[seed]["closest"]))
            if len(pts)>1:
                d.line(pts,fill=c,width=3)
    label(44,948,"Plots show 4 to 10.75 seconds and cap distances at 4 m. Labels use the full swim.",14,slate)
    paper.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    for key in ("baseline","candidate","before","after","output"):
        p.add_argument(key,type=Path)
    plot(**vars(p.parse_args()))
