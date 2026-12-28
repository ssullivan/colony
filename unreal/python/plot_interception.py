"""Matched navigation outcomes and one full swimming trace."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont

from score_interception import read, labels


def render(paths,output):
    groups = [read(p,12) for p in paths]
    if not all(g.keys()==groups[0].keys() for g in groups[1:]):
        raise ValueError("Unpaired navigation runs")
    folder = paths[-1]
    trial = json.loads((folder/"gaze-0-learned.json").read_text())
    rows = trial["diagnostic"][:51]
    truth = labels(folder)
    target = np.array([truth[r["ack"]] for r in rows])
    gap = np.flatnonzero(target[:,0]==512)
    navy,muted,teal,red = "#153449","#536b7e","#007c72","#b65125"
    canvas = Image.new("RGB",(1240,1130),"#f3f8fa")
    draw = ImageDraw.Draw(canvas)
    def text(x,y,s,size=18,c=navy,bold=False):
        draw.text((x,y),s,font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=c)
    text(42,22,"Intercepting a moving sphere while swimming",35,navy,True)
    text(43,81,"First trial    /    Seed "+str(trial["seed"])+"    /    Shading marks full blockage from both eye positions",20,muted)
    for x,k,axis,lo,hi in [(82,0,"Yaw", -20,40),(686,1,"Pitch",-90,10)]:
        def xy(i,angle):
            return x+9.6*i,185+205*(hi-angle)/(hi-lo)
        text(x,131,axis,21,navy,True)
        if len(gap):
            draw.rectangle([xy(gap[0],hi),xy(gap[-1]+1,lo)],fill="#cde1e8")
        for angle in range(lo,hi+1,20):
            v = xy(0,angle)[1]
            text(x-52,v-10,f"{angle}\u00b0",15,muted)
            draw.line((x,v,x+480,v),fill="#b7cbd5")
        for i in range(0,51,10):
            text(xy(i,0)[0]-10,401,f"{i*.05:g}s",16,muted)
        for col,series in [(red,[r["pose"][k] for r in rows]),(navy,target[:,k+1]),
                           (teal,[np.degrees(r["track"][k]) if r.get("intercept") else None for r in rows])]:
            for i in range(1,len(rows)):
                if series[i-1] is not None and series[i] is not None:
                    draw.line([xy(i-1,series[i-1]),xy(i,series[i])],fill=col,width=3)
    for x,label,col in [(75,"Actual sphere direction",navy),(434,"Estimated direction",teal),(816,"Physical gaze",red)]:
        text(x,442,label,19,col,True)
    text(42,494,"While climbing, the fish can remember a target below its downward eye limit of 22 degrees.",19,muted)
    text(42,558,"12 paired swims",26,navy,True)
    for x,name in zip([46,215,456,699,947],["Reef seed","Previous fish","Add prediction","Train, prediction off","Train, prediction on"]):
        text(x,615,name,19,navy,True)
    for i,seed in enumerate(sorted(groups[0])):
        y = 659+33*i
        if not i%2:
            draw.rectangle((36,y-4,1200,y+28),fill="white")
        text(46,y,str(seed),17)
        for x,g in zip([215,456,699,947],groups):
            r = g[seed]
            label = "Clean arrival" if r["reached"] and not r["contacts"] else "Arrival" if r["reached"] else "Miss"
            if r["contacts"]:
                label += f'  /  {r["contacts"]} contact'+("s" if r["contacts"]!=1 else "")
            text(x,y,label,17,red if r["contacts"] else teal if r["reached"] else muted,True)
    text(44,1078,"Arrival requires coming within 0.60 m. Left pair shares the previous weights. Right pair shares the trained weights.",18,muted)
    canvas.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folders",type=Path,nargs=4)
    p.add_argument("output",type=Path)
    args = p.parse_args()
    render(args.folders,args.output)
