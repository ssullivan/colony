"""Sensor frames and held-out error plots from paired coral crossings."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from score_coral import paired,labels


def render(folder,output):
    data = paired(folder,12)
    truth = labels(folder)
    navy,muted,red,green = "#13334a","#496879","#b14422","#00736e"
    image = Image.new("RGB",(1250,1110),"#f3f7f9")
    pen = ImageDraw.Draw(image)
    def text(x,y,s,size=18,c=navy,b=False):
        pen.text((x,y),s,fill=c,font=ImageFont.truetype("segoeuib.ttf" if b else "segoeui.ttf",size))
    text(40,22,"Where is the fish looking before the sphere returns?",34,navy,True)
    text(42,78,"12 crossings on six new reefs   /   Actual left-eye frames from the first trial   /   Time relative to reappearance",19,muted)
    name = next(iter(data))
    gap = data[name]["memory"]
    end = gap["end"]
    start = gap["start"]
    for j,(frame,title) in enumerate([(start-22,"Approach"),((start+end)//2,"Hidden"),(end-1,"Last hidden frame"),(end+19,"After return")]):
        x = 42+j*295
        text(x,123,title,21,navy,True)
        text(x,155,f"{(frame-end)*50:+d} ms",17,muted)
        raw = np.load(folder/(name+"_memory.npy"))[frame]
        image.paste(Image.fromarray(raw),(x,187))
        for dx,dy in [(1,0),(-1,0),(0,1),(0,-1)]:
            pen.line((x+128+4*dx,315+4*dy,x+128+11*dx,315+11*dy),fill="#38ffdc",width=2)
    text(42,456,"The cross marks the gaze center. The sphere is fully behind coral in the two middle frames.",18,muted)
    text(42,506,"First crossing    /    Horizontal direction",22,navy,True)
    text(665,506,"All crossings    /    Gaze error before return",22,navy,True)
    x0,y0=98,591
    def xy(i,v):
        return x0+(i-(start-16))/(end-start+33)*475,y0+145-3.6*v
    pen.rectangle((xy(start,40),xy(end,-40)),fill="#dbe7ec")
    text(xy(start,40)[0]+6,y0+3,"Hidden",15,muted)
    for v in (-40,-20,0,20,40):
        y = xy(start,v)[1]
        text(44,y-12,f"{v:+d}\u00b0",16,muted)
        pen.line((x0,y,x0+475,y),fill="#c3d4dc")
    for mode,col in [("original",red),("memory",green)]:
        rows = json.loads((folder/(name+"_"+mode+".json")).read_text())
        indices = range(start-16,end+18)
        pen.line([xy(i,rows[i]["pose"][0]) for i in indices],fill=col,width=4)
    pen.line([xy(i,truth[rows[i]["ack"]][1]) for i in indices],fill=navy,width=2)
    for i in range(end-30,end+18,10):
        if i>=start-16:
            text(xy(i,0)[0]-18,896,f"{(i-end)*.05:+.1f}s",16,muted)
    text(44,550,"Sphere",18,navy,True)
    text(154,550,"Original",18,red,True)
    text(266,550,"Predictive gaze",18,green,True)
    text(667,550,"Start side    Speed",16,muted)
    maxerr = max(20,max(r[m]["error"] for r in data.values() for m in r))
    def ex(v):
        return 853+v*340/maxerr
    for v in [0,8,maxerr]:
        text(ex(v)-10,550,f"{v:g}\u00b0",16,muted)
    pen.rectangle((853,583,ex(8),942),fill="#d9f0eb")
    for i,(k,pair) in enumerate(data.items()):
        seed,side,speed = k.split("_")
        y = 598+i*30
        text(668,y-11,"Left" if side=="-1" else "Right",16)
        text(754,y-11,speed+" cm/s",16)
        a,b = [ex(pair[m]["error"]) for m in ("original","memory")]
        pen.line((a,y,b,y),fill="#9fb6c1",width=2)
        for x,c in [(a,red),(b,green)]:
            r = 8 if c==red and abs(a-b)<3 else 5
            pen.ellipse((x-r,y-r,x+r,y+r),fill=c)
    text(42,963,"The shaded band on the right marks gaze within 8 degrees of the sphere's center when the first part becomes visible.",18,muted)
    text(42,1007,"Measured 50 ms before return",19,navy,True)
    for j,(m,col) in enumerate([("original",red),("memory",green)]):
        vals = [r[m]["error"] for r in data.values()]
        title = "Original" if j==0 else "Predictive"
        text(42+565*j,1043,f"{title}    {sum(v<=8 for v in vals)}/12 within 8\u00b0    |    {np.mean(vals):.1f}\u00b0 mean error",21,col,True)
    image.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    args = p.parse_args()
    render(args.folder,args.output)
