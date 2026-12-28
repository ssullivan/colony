"""Plot recorded numerical sensor samples at matched entry times."""
import argparse
from pathlib import Path
import numpy as np
import torch
from PIL import Image,ImageDraw,ImageFont
from compare_vision import sample


def plot(folder,output):
    torch.set_num_threads(1)
    sensors = []
    for code in (7,187):
        with np.load(folder/f"317020_-1_{code}.npz") as d:
            sensors.append(torch.from_numpy(d["eyes"]))
    diff = (sensors[0].short()-sensors[1].short()).abs()>35
    first = int((diff[..., -16:].flatten(1).sum(1)>50).nonzero()[0,0])
    eye = int(diff[first].flatten(1).sum(1).argmax())
    image = Image.new("RGB",(1232,1182),"#101923")
    draw = ImageDraw.Draw(image)
    def label(x,y,text,size=20,color="#e6f1f5"):
        draw.text((x,y),text,font=ImageFont.truetype("segoeui.ttf",size),fill=color)
    label(20,8,"Right-edge entry   /   Same camera frames at two sampling densities",28)
    for j,delay in enumerate((0,4,10,20)):
        label(166+266*j,62,f"+{delay*50} ms" if delay else "First edge difference",19)
    for i,raw in enumerate(sensors):
        for k,mode in enumerate((32,"fovea")):
            y = 100+268*(2*i+k)
            label(18,y+99,("Sphere","Ring")[i],22)
            label(18,y+132,("32 x 32","Foveated")[k],20,"#76dfcd")
            values,_ = sample(raw[[first+d for d in (0,4,10,20)],eye],mode)
            for j,frame in enumerate(values):
                image.paste(Image.fromarray(frame.round().byte().numpy()),(166+266*j,y))
    image.save(output)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    args = p.parse_args()
    plot(args.folder,args.output)
