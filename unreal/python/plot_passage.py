"""Compare matched swims and inspect stereo estimates on the first trial."""
from pathlib import Path
import argparse
import json
from PIL import Image, ImageDraw, ImageFont
from score_interception import read


def render(paths,output):
    groups = [read(p,12) for p in paths]
    if not all(g.keys()==groups[0].keys() for g in groups):
        raise ValueError("Mismatched seeds")
    sample = json.loads((paths[-1]/"gaze-0-learned.json").read_text())
    rows = sample["diagnostic"]
    navy,gray,teal,orange = "#163753","#456479","#00796d","#b64417"
    image = Image.new("RGB",(1180,990),"#f3f8fa")
    draw = ImageDraw.Draw(image)
    def text(x,y,s,size=18,color=navy,bold=False):
        font = ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        draw.text((x,y),s,font=font,fill=color)
    text(45,25,"Navigating a moving target behind coral",34,navy,True)
    text(45,84,"12 matched reefs   /   Clean arrivals finish within 60 cm of the sphere without touching coral",20,gray)
    text(45,146,"Swimmer",18,gray)
    for x,label in [(412,"Clean"),(610,"After contact"),(812,"Missed"),(987,"Contacts")]:
        text(x,146,label,18,gray)
    for i,(name,group) in enumerate(zip(["Original","Trained, previous steering","Trained, stereo planner","Trained, time discount"],groups)):
        y=183+51*i
        draw.rectangle((36,y,1140,y+47),"white")
        text(46,y+8,name,20,navy,True)
        count = sum(r["reached"] for r in group.values())
        clean = sum(r["reached"] and not r["contacts"] for r in group.values())
        hits = sum(r["contacts"] for r in group.values())
        for x,value,c in [(412,clean,teal),(610,count-clean,orange),(812,12-count,gray),(987,hits,navy)]:
            text(x,y+8,str(value),21,c,True)
    text(45,428,"First time-discounted swim   /   Reef "+str(sample["seed"]),23,navy,True)
    text(45,476,"Minimum estimated hull clearance over the chosen 1.2 s path",19,teal,True)
    text(45,686,"Estimated travel needed to stop",19,orange,True)
    for k,top,maximum,color in [("clearance",526,3.,teal),("stop",736,1.2,orange)]:
        def xy(t,v):
            return (108+1000*t/len(rows),top+128*(1-v/maximum))
        for v in (0.,maximum/2,maximum):
            y=xy(0,v)[1]
            text(39,y-12,f"{v:.1f} m",16,gray)
            draw.line((107,y,1108,y),fill="#c6d7df")
        last=None
        for i,r in enumerate(rows):
            val=r["passage"].get(k)
            point=xy(i,max(0.,min(val,maximum))) if val is not None else None
            if point and last:
                draw.line((last,point),fill=color,width=3)
            last=point
        if k=="stop":
            for t in range(0,len(rows),40):
                text(xy(t,0)[0]-10,874,str(t//20)+" s",16,gray)
    text(44,932,"Gaps indicate missing stereo points. Clearance below zero is plotted at zero. Both curves are estimates.",18,gray)
    image.save(output)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folders",nargs=4,type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    render(args.folders,args.output)
