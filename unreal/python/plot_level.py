"""Visual comparison of matched moving-target trials."""
import argparse
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from compare_swims import read,compare


def render(a,b,output,title="Horizontal visual steering",before="Original route",after="Horizontal steering"):
    stats = compare(a,b,len(a))
    if not a:
        raise ValueError("No trials to plot")
    w,h = 1150,330+len(a)*48
    image = Image.new("RGB",(w,h),"#f4f8fa")
    pen = ImageDraw.Draw(image)
    navy,muted,teal,red = "#12324a","#486778","#006d68","#ae4215"
    def text(x,y,s,size=18,color=navy,bold=False):
        font = ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        pen.text((x,y),s,font=font,fill=color)
    text(38,22,title,36,navy,True)
    text(40,80,f"{len(a)} matched reefs    /    Moving targets    /    Arrival at 0.600 m or closer",21,muted)
    for i,(key,label) in enumerate([("arrival","Targets reached"),("clean","Contact-free arrivals"),("hits","Coral contacts")]):
        x = 40+i*360
        pen.rounded_rectangle((x,133,x+344,213),10,fill="white")
        text(x+15,138,label,17,muted)
        text(x+15,162,f'{stats[key]["before"]}   \u2192   {stats[key]["after"]}',29,navy,True)
    for x,s in [(44,"Reef seed"),(182,"Target"),(385,before),(762,after)]:
        text(x,233,s,19,navy,True)
    for i,(seed,row) in enumerate(a.items()):
        y = 272+i*48
        if i%2==0:
            pen.rectangle((34,y-4,1115,y+43),fill="white")
        text(44,y+5,str(seed))
        pattern = row["task"][2]
        text(182,y+5,f"Pattern {pattern}" if pattern else "Sphere")
        for x,t in [(385,row),(762,b[seed])]:
            label = "Clean arrival" if t["clean"] else ("Arrival" if t["arrival"] else "Miss")
            if t["hits"]:
                label += f'   /   {t["hits"]} hit'+("s" if t["hits"]>1 else "")
            color = teal if t["clean"] else (red if t["hits"] else muted)
            text(x,y+5,label,18,color,True)
            text(x+232,y+5,f'{t["closest"]:.3f} m',18,muted)
    text(42,h-42,"Distances show the closest approach in each swim. Contact counts include repeated hits.",17,muted)
    image.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("base",type=Path)
    p.add_argument("level",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--title",default="Horizontal visual steering")
    p.add_argument("--before",default="Original route")
    p.add_argument("--after",default="Horizontal steering")
    args = p.parse_args()
    render(read(args.base),read(args.level),args.output,args.title,args.before,args.after)
