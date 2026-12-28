"""Paired opening evaluations, including the largest change in predicted risk."""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image,ImageFont,ImageDraw
from score_reacquire import comparison


def plot(paths,out):
    groups = comparison(paths)
    logs = {}
    for file in paths[-1].glob("gaze-*-learned.json"):
        trial = json.loads(file.read_text())
        logs[trial["seed"]] = file,trial["diagnostic"]
    if len(logs)!=8:
        raise ValueError("Expected the eight-reef panel")
    canvas = Image.new("RGB",(1220,790),"#0a1c28")
    draw = ImageDraw.Draw(canvas)
    white,gray,green,red,blue = "#f1f7ff","#adc1cd","#55e1bb","#ff9379","#80c8ff"
    def label(x,y,text,size=18,color=white,bold=False):
        draw.text((x,y),str(text),font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=color)
    label(36,20,"Can the fish find a clear passage?",34,white,True)
    label(38,76,"Same eight reefs in each column    /    Clean arrival means within 60 cm of the target without coral contact.",19,gray)
    for x,h in zip((40,255,492,729,993),("Reef seed","Current fish","Scoring off","Sparse model","Plans changed")):
        label(x,125,h,19,blue,True)
    peak = None
    cycles = []
    for i,seed in enumerate(sorted(logs)):
        y = 164+40*i
        draw.rectangle((30,y,1190,y+37),fill=("#153142","#112839")[i%2])
        label(40,y+5,seed)
        for x,g in zip((255,492,729),groups):
            r = g[seed]
            result = "Clean" if r["clean"] else "Contact" if r["hits"] else "Miss"
            if r["hits"] and not r["arrival"]:
                result = "Miss + contact"
            label(x,y+5,result,18,green if r["clean"] else red)
        file,rows = logs[seed]
        changes = 0
        for j,row in enumerate(rows):
            p = row["passage"]
            cycles.append(row["cycle_ms"])
            if p.get("rerouted"):
                changes += 1
            if "blocked" in p:
                drop = p["original_risk"]-p["blocked"]
                if peak is None or drop>peak[0]:
                    peak = drop,file,j,seed,p
        label(993,y+5,f"{changes} / {len(rows)}")
    print("Round trip p95",np.percentile(cycles,95))
    drop,file,j,seed,p = peak
    print("Largest risk change",seed,j,p)
    frames = np.load(file.with_suffix(".npy"),mmap_mode="r")
    for i,title in enumerate(["Left eye","Right eye"]):
        x = 36+252*i
        canvas.paste(Image.fromarray(frames[j,i]).resize((224,224)),(x,516))
        label(x,746,title,17,gray)
    label(551,520,"Largest change in predicted risk",24,white,True)
    label(551,565,f"Reef {seed}   /   {j*.05:.2f} s into the swim",18,gray)
    label(551,607,"Original plan",18,gray)
    label(820,607,"Selected plan",18,gray)
    for x,key,color in [(551,"original_risk",red),(820,"blocked",green)]:
        label(x,632,f"{p[key]:.3f}",35,color,True)
    label(551,700,"Scores range from 0 to 1. Lower means less predicted risk.",17,gray)
    label(551,729,"The unchosen plan was never executed.",17,gray)
    canvas.save(out)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("paths",type=Path,nargs=3)
    parser.add_argument("out",type=Path)
    plot(**vars(parser.parse_args()))
