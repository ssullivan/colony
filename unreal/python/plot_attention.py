"""Render measured eye angle and scheduler decisions from paired navigation."""
import argparse
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont


def plot(folder,out):
    traces = [json.loads(p.read_text()) for p in sorted(folder.glob("gaze-*-learned.json"))]
    img = Image.new("RGB",(1160,190+112*len(traces)),"#101923")
    draw = ImageDraw.Draw(img)
    def label(x,y,text,size=18,color="#e7f3ff"):
        draw.text((x,y),text,font=ImageFont.truetype("segoeui.ttf",size),fill=color)
    colors = {"target":"#ffbd58","path":"#258e94","override":"#495b71"}
    label(26,14,"Where the fish looked during navigation",29)
    label(26,62,"White line shows measured angle from straight ahead (0 to 40 degrees).")
    for x,k,name in [(26,"target","Track candidate"),(256,"path","Look ahead"),(466,"override","Pitch or escape override")]:
        draw.rectangle((x,103,x+24,117),fill=colors[k])
        label(x+34,96,name)
    for i,t in enumerate(traces):
        y = 158+i*112
        label(26,y,f"Reef {t['seed']}",17)
        state = "Reached" if t["arrival"] else "Missed"
        label(26,y+27,f"{state}  /  {t['contacts']} contact"+("" if t["contacts"]==1 else "s"),15,"#a7bccb")
        for j,m in enumerate(t["modes"]):
            x = 204+3*j
            draw.rectangle((x,y,x+2,y+69),fill=colors[m])
        draw.line([(204+3*j,y+68-v*1.65) for j,v in enumerate(t["excursions"])],
                  fill="#ffffff",width=2)
        for sec in range(0,15,2):
            label(204+sec*60,y+72,f"{sec}s",14,"#8eaaba")
    img.save(out)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("out",type=Path)
    args = p.parse_args()
    plot(args.folder,args.out)
