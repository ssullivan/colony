"""Compare matched left-eye observations of an independently moving target."""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont


def plot(folder,output,seed,side,speed):
    key = f"{seed}_{side}_{speed}"
    with np.load(folder/f"{key}.npz") as d:
        rows = [d["eyes"][:,0]]
    for enabled in (0,1):
        with np.load(folder/"swims"/f"{key}_{enabled}.npz") as d:
            rows.append(d["images"])
    canvas = Image.new("RGB",(1232,976),"#101923")
    draw = ImageDraw.Draw(canvas)
    def text(x,y,msg,size=19,color="#e6f1f5"):
        draw.text((x,y),msg,font=ImageFont.truetype("segoeui.ttf",size),fill=color)
    text(22,14,"Independent target motion   /   Left-eye camera",29)
    text(22,60,f"Reef {seed}     /     {speed/100:.1f} m/s     /     Target stops 27 degrees off-center",18,"#88ded2")
    for j,t in enumerate((4,14,25,47)):
        x = 160+j*266
        text(x,106,f"{(t+1)*50} ms")
        for i,name in enumerate(("Fish still","Reflex off","Reflex on")):
            y = 145+i*272
            if not j:
                text(20,y+106,name,21)
            canvas.paste(Image.fromarray(rows[i][t]),(x,y))
            draw.line((x+127,y-5,x+127,y+7),fill="#88ded2",width=2)
    canvas.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    p.add_argument("--seed",type=int,default=1917381)
    p.add_argument("--side",type=int,default=1)
    p.add_argument("--speed",type=int,default=160)
    plot(**vars(p.parse_args()))
