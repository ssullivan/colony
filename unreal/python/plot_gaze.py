"""Compare physical camera frames and measured eye angles at the same times."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image,ImageDraw,ImageFont


def plot(folder,output,seed):
    screen = Image.new("RGB",(1236,1300),"#0e1921")
    pen = ImageDraw.Draw(screen)
    def text(x,y,label,size=19,color="#e3edf4"):
        pen.text((x,y),label,font=ImageFont.truetype("segoeui.ttf",size),fill=color)
    text(22,12,"Looking at a moving target   /   Left eye",30)
    text(22,60,f"Body held still     /     Reef {seed}     /     Angles show measured yaw and pitch",19,"#85dacc")
    for r,(side,speed) in enumerate(((-1,80),(1,160))):
        for active in (0,1):
            with np.load(folder/f"{seed}_{side}_{speed}_{active}.npz") as d:
                y = 134+294*(2*r+active)
                text(18,y+87,"Learned" if active else "Fixed",23)
                text(18,y+126,f"{speed/100:.1f} m/s",18,"#85dacc")
                for j,t in enumerate((3,14,24,49)):
                    x = 160+266*j
                    if r==0 and not active:
                        text(x,97,f"{50*(t+1)} ms")
                    screen.paste(Image.fromarray(d["images"][t]),(x,y))
                    pen.line((x+128,y-3,x+128,y+8),fill="#85dacc",width=2)
                    a,b = d["poses"][t]
                    text(x,y+258,f"Yaw {a:+.1f}     Pitch {b:+.1f}",16,"#98b6c5")
    screen.save(output)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--seed",type=int,default=2761351)
    plot(**vars(parser.parse_args()))
