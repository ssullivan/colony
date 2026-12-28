"""Plot numerical sensor data and activation maps from the motion pathway."""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont
import torch
from motion import restore_motion
from study import pool


@torch.no_grad()
def plot(ck,sweeps,focus,output):
    torch.set_num_threads(1)
    net = restore_motion(torch.load(ck,map_location="cpu",weights_only=True))
    with np.load(sweeps/"317020_-1_7.npz") as d:
        frames = pool(d["eyes"])
    now,old = frames[16:17],frames[12:13]
    x = torch.cat((now,old),1)
    delta = (now-old).abs().mean(1)
    response = (net(x).sigmoid()-.55).relu()*(delta*15).clamp(max=1)
    canvas = Image.new("RGB",(1100,1010),"#101923")
    draw = ImageDraw.Draw(canvas)
    def label(x,y,text,size=19,fill="#e6f1f5"):
        draw.text((x,y),text,font=ImageFont.truetype("segoeui.ttf",size),fill=fill)
    label(20,12,"How the fish finds motion",27)
    label(20,53,"Recorded sweep   /   Coarse stereo input and response before steering",18,"#88ded2")
    for j,(title,values) in enumerate(zip(
            ("200 ms earlier","Current frame","Change magnitude x 4","Learned motion response"),
            (old[0,0],now[0,0],delta[0]*4,response[0]/.45))):
        pos = 20+j*266
        label(pos,89,title)
        pixels = (values.clamp(0,1)*255).byte().numpy()
        canvas.paste(Image.fromarray(pixels).resize((256,256),Image.Resampling.NEAREST),(pos,122))
    label(20,402,"Closed-loop test on a new reef",27)
    label(20,445,"Left eye   /   Same starting turn, then the fish controls yaw",18,"#88ded2")
    for i in (0,1):
        with np.load(focus/f"921673_-1_{i}.npz") as d:
            for j,t in enumerate((0,9,19,35)):
                left,top = 20+j*266,486+262*i
                canvas.paste(Image.fromarray(d["images"][t]),(left,top))
                draw.rectangle((left,top,left+155,top+27),fill="#101923")
                label(left+4,top+1,f'{"On" if i else "Off"}   {(t+1)*50} ms',16,"#88ded2")
    canvas.save(output)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    for key in ("ck","sweeps","focus","output"):
        parser.add_argument(key,type=Path)
    plot(**vars(parser.parse_args()))
