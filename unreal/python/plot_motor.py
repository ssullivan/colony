"""Plot mean gyro tracking error at 20 Hz over matched swims."""
import argparse
from pathlib import Path
import json
from math import degrees
from statistics import mean
from PIL import Image,ImageDraw,ImageFont
from compare_motor import report,load


def render(current,adaptive,count,output):
    stats = report(current,adaptive,count)
    traces = {}
    for path in (current,adaptive):
        raw = path.read_bytes()
        folder = Path(raw.decode("utf-16" if raw.startswith(b"\xff\xfe") else "utf-8-sig").splitlines()[0].split(" (")[0])
        for key,r in load(path)[1].items():
            k = int(r["adaptive"])
            file = folder/f"{key[0]}-{key[1]}-{k}.json"
            trace = json.loads(file.read_text())["errors"]
            if len(trace)!=r["ticks"]:
                raise ValueError("Trace length mismatch")
            traces.setdefault((key[0],k),[]).append(trace)
    length = min(120,min(len(t) for group in traces.values() for t in group))
    image = Image.new("RGB",(1240,990),"#f2f6f9")
    draw = ImageDraw.Draw(image)
    ink,muted = "#163148","#526981"
    colors = ["#b54b26","#03746e"]
    def text(x,y,s,size=18,color=ink,bold=False):
        font = ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        draw.text((x,y),s,font=font,fill=color)
    text(36,20,"How closely did the fish follow the requested turns?",32,ink,True)
    text(37,74,f"Mean pitch and yaw rate error in degrees/s across {count} reefs. Lower is better.",20,muted)
    for i,label in enumerate(["Current","Adaptive"]):
        text(936+132*i,74,label,20,colors[i],True)
    names = ["Normal steering","30% weaker","40% stronger","50 ms delay","150 ms delay","30% stronger + 100 ms delay"]
    for j,(key,label) in enumerate(zip(stats,names)):
        x,y = 34+594*(j%2),129+266*(j//2)
        draw.rounded_rectangle((x,y,x+576,y+250),12,fill="white")
        text(x+16,y+10,label,21,ink,True)
        lock = stats[key]["adaptive"]["median_ms"]
        text(x+391,y+14,f"Estimate   {lock:g} ms" if lock is not None else "No estimate",16,muted)
        lines = [[degrees(mean(sample)) for sample in zip(*traces[key,k])][:length] for k in range(2)]
        peak = max(map(max,lines))
        top = next(s for s in [.1,1,5,10,25,50,75,100,150,200,300,500] if s>=peak)
        for frac in [0,.5,1]:
            v = y+198-140*frac
            text(x+8,v-11,f"{frac*top:g}",15,muted)
            draw.line((x+48,v,x+551,v),fill="#d9e2eb")
        for i in range(length//20+1):
            text(x+42+503*i*20/length,y+207,f"{i}s",15,muted)
        for k,line in enumerate(lines):
            draw.line([(x+48+503*(i+1)/length,y+198-140*v/top) for i,v in enumerate(line)],colors[k],3)
    text(36,943,"Vertical scales vary. Estimate is the median start of five consecutive correct readings. Time is simulated.",18,muted)
    image.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("current",type=Path)
    p.add_argument("adaptive",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--count",type=int,default=4)
    a = p.parse_args()
    render(a.current,a.adaptive,a.count,a.output)
