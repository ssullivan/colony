"""Read-only school observer. No actions, privileged pixels or training callbacks."""
import argparse
import mmap
import struct
from pathlib import Path

import torch
from PIL import Image, ImageDraw, ImageFont
from bridge import Colony, SIZE
from compare_vision import sample
from projection import Vision, rectify
from score_retina import gray, slopes


def render(eyes, pose, cfg):
    shown = rectify(eyes,cfg)
    packed,_ = sample(torch.tensor(shown),'fovea')
    canvas = Image.new("RGB",(1100,640),"#091824")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype("segoeui.ttf",18)
    def label(x,y,s):
        draw.text((x,y),s,font=font,fill="#d0e9f1")
    label(20,12,f"Stereo    /    {cfg.source} px source    /    {cfg.fov:g}°    /    {cfg.baseline_cm:g} cm")
    label(644,12,f"Gaze    /    yaw {pose[0]:+.2f}°    /    pitch {pose[1]:+.2f}°")
    for j,(title,pair) in enumerate([("Sensor",eyes),("Geometry input",shown),
                                     ("Foveated preview",packed.numpy())]):
        label(20+j*272,54,title)
        for i,img in enumerate(pair):
            canvas.paste(gray(img),(20+j*272,90+i*270))
    label(836,54,"Samples per unit area")
    t,r = slopes(cfg)
    density = 1/(t*r)
    canvas.paste(gray(255*density/density.max()),(836,90))
    for i,text in enumerate(["Left eye above","Right eye below",f"Center    {1/t.min():.2f}× linear",
                             f"Edge    {1/r.max():.2f}× radial",f"Exponent    {cfg.exponent:g}",
                             "Preview uses rectified eyes"]):
        label(836,375+35*i,text)
    return canvas


def watch(slot,output):
    channel = rf"Local\ColonySchoolV2_{slot}"
    torch.set_num_threads(1)
    with mmap.mmap(-1,SIZE,tagname=channel,access=mmap.ACCESS_READ) as mem:
        if mem[:4]!=b"COL1":
            raise RuntimeError("Start a school worker before attaching")
        with mmap.mmap(-1,28,tagname=channel+"_Retina",access=mmap.ACCESS_READ) as meta:
            tag,size,a,p,f,b,toe = struct.unpack("<4s6f",meta[:])
        if tag not in (b"WRP1",b"REC1"):
            raise RuntimeError("Rebuild worker for calibration metadata")
        cfg = Vision("warped" if tag==b"WRP1" else "uniform","uniform",int(size),a,p,f,b,toe)
        env = Colony(buffer=mem,timeout=.3)
        def frame():
            obs,_ = env.read()
            return render(obs["eyes"],env.eye_pose,cfg)
        if output:
            frame().save(output)
            return
        import tkinter as tk
        from PIL import ImageTk
        window = tk.Tk()
        window.title("Colony retinal monitor")
        view = tk.Label(window)
        view.pack()
        def refresh():
            if mem[:4]!=b"COL1":
                window.title("Colony retinal monitor  /  worker stopped")
                return
            try:
                view.image = ImageTk.PhotoImage(frame())
                view.configure(image=view.image)
            except TimeoutError:
                pass
            window.after(125,refresh)
        refresh()
        window.mainloop()


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--slot",type=int,default=0)
    parser.add_argument("--output",type=Path)
    watch(**vars(parser.parse_args()))
