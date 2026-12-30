"""Plot actual synchronized raw inputs and direct stereo support from a saved swim."""
import argparse
import json
import numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import torch
from binocular import Rig
from odometry import centers
from projection import Vision
from native_retina import triangulate,retina
from score_coral import labels


def preview(folder,out):
    cfg = Vision(**json.loads((folder/'vision.json').read_text()))
    if cfg.mode!='warped':
        raise ValueError("Expected a warped crossing capture")
    truth = labels(folder)
    canvas = Image.new('RGB',(946,972),'#071a29')
    d = ImageDraw.Draw(canvas)
    def label(x,y,text,size=17):
        d.text((x,y),text,font=ImageFont.truetype("segoeui.ttf",size),fill='#cae9ef')
    label(20,12,"Colony    /    Native retinal stereo",26)
    for j,title in enumerate(["Left eye","Right eye","Accepted depth samples"]):
        label(20+j*310,60,title)
    for i,(arm,title) in enumerate([(0,'Small sphere'),(2,'Coral opening'),(1,'Partial occlusion')]):
        path = folder/f'gaze-{arm}-learned.json'
        trace = json.loads(path.read_text())
        rows = trace['diagnostic']
        tick = 0
        if i==2:
            tick = min(range(12),key=lambda j:abs(truth[rows[j]['ack']][0]-210))
        row = rows[tick]
        eyes = np.load(path.with_suffix('.npy'),mmap_mode='r')[tick]
        _,z,uv = triangulate(torch.tensor(eyes).float(),Rig(),row['pose'],centers,cfg)
        y = 97+i*286
        label(20,y,f"{title}    /    seed {trace['seed']}    /    frame {tick}    /    {len(z)} of 49 sites")
        for j in range(3):
            img = Image.fromarray(eyes[j%2]).convert('RGB')
            if j==2:
                draw = ImageDraw.Draw(img)
                for (u,v),depth in zip(retina(torch.tensor(uv),cfg).numpy(),z):
                    draw.ellipse((u-3,v-3,u+3,v+3),fill='#ffc663' if depth<3 else '#21eaff',outline='#071a29')
            canvas.paste(img,(20+j*310,y+26))
    label(20,954,"Amber < 3 m    /    cyan >= 3 m    /    offline replay with a fixed site grid",13)
    canvas.save(out)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('folder',type=Path)
    ap.add_argument('out',type=Path)
    torch.set_num_threads(1)
    preview(**vars(ap.parse_args()))
