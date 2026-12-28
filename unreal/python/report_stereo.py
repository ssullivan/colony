"""Offline binocular replay. Truth only enters the score and pixel inspector."""
import argparse
import base64
import io
import json
from pathlib import Path
import time
import numpy as np
import torch
from PIL import Image,ImageDraw,ImageFont
from binocular import estimate,Rig,sparse

DEPTH = [(254,97,62),(255,198,75),(67,221,173),(33,151,203),(68,70,161)]
QUALITY = [(53,32,93),(53,82,155),(26,156,157),(127,208,117),(255,236,103)]


def palette(values,colors):
    return np.stack([np.interp(values,np.linspace(0,1,len(colors)),ch)
                     for ch in zip(*colors)],-1).astype('uint8')


def png(image):
    out = io.BytesIO()
    image.save(out,format="PNG")
    return "data:image/png;base64,"+base64.b64encode(out.getvalue()).decode()


def sheet(images,pose,coverage):
    canvas = Image.new("RGB",(1512,595),"#0c1b27")
    draw = ImageDraw.Draw(canvas)
    def label(x,y,s,size=18,color="#b4ccd8",bold=False):
        draw.text((x,y),s,font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size),fill=color)
    label(26,15,"Binocular depth    /    Reef 01",30,"white",True)
    label(860,27,f"Yaw {pose[0]:g} deg     Pitch {pose[1]:g} deg      |      {coverage:.1%} of frame matched",20)
    for i,(im,title) in enumerate(zip(images,["Left eye","Right eye","Estimated depth","Match confidence"])):
        x = 26+370*i
        label(x,80,title,22,"#e3f6fa",True)
        canvas.paste(im.resize((350,350),Image.Resampling.NEAREST),(x,120))
        if i<2:
            label(x,485,"256 x 256    /    8-bit grayscale")
        else:
            ramp = palette(np.linspace(0,1,350),DEPTH if i==2 else QUALITY)
            canvas.paste(Image.fromarray(np.tile(ramp[None],(12,1,1))),(x,488))
            label(x,504,"0 m          2             4             6          8+ m" if i==2 else "Low                                      High")
    label(26,550,"Black in the maps means no reliable match. Depth is measured along the left camera axis. Confidence is a score, not a probability.",19)
    return canvas


def summary(z,c,k,truth):
    output = {}
    for lo,hi in [(0,2),(2,4),(4,6),(6,8),(0,8),(8,100)]:
        band = (truth>lo)&(truth<=hi)
        for cut in ([.12,.7] if hi==8 and lo==0 else [.12]):
            valid = band&(c>=cut)
            if not valid.any():
                continue
            err = abs(z[valid]-truth[valid])
            output[f"{lo}-{hi} m at {cut}"] = dict(n=int(valid.sum()),coverage=float(valid.sum()/band.sum()),
                median_m=float(np.median(err)),integer_m=float(np.median(abs(k[valid]-truth[valid]))),
                p90_m=float(np.percentile(err,90)),within10=float(np.mean(err/truth[valid]<=.1)))
    return output


def render(folder,out):
    out.parent.mkdir(parents=True,exist_ok=True)
    torch.set_num_threads(3)
    frames,records,times = [],[],[]
    samples,latency,possible = [],[],0
    for file in sorted(folder.glob("pair-*.npz")):
        with np.load(file) as row:
            eyes,pose,truth = row["eyes"],row["pose"],row["truth"]
            rig = Rig(*map(float,row["optics"]))
        start = time.perf_counter()
        z,c,k = estimate(eyes,pose,rig)
        times.append(time.perf_counter()-start)
        points_start = time.perf_counter()
        p = sparse(eyes,pose,rig)
        latency.append(time.perf_counter()-points_start)
        local = (p-[.12,-rig.baseline/2,.02])@rig.camera(pose,-1).numpy()
        x,y = np.rint(local[:,1:]/local[:,:1]*[rig.focal,-rig.focal]+127.5).astype(int).T
        keep = (truth[y,x]>0)&(truth[y,x]<=8)
        samples.extend(abs(local[keep,0]-truth[y[keep],x[keep]]))
        tested = truth[27:230:25,27:230:25]
        possible += int(((tested>0)&(tested<=8)).sum())
        records.append((z,c,k,truth))
        images = [Image.fromarray(eye) for eye in eyes]
        for data,colors in [(z/8,DEPTH),(c,QUALITY)]:
            rgb = palette(data,colors)
            rgb[c==0] = 0
            images.append(Image.fromarray(rgb))
        if not frames:
            sheet(images,pose,(z>0).mean()).save(out.with_suffix(".png"))
        # Lossless packed values for offline inspection in the browser.
        raw = np.stack((z,c,truth)).clip(0,65).astype(float)
        payload = base64.b64encode(np.rint(raw*1000).astype("<u2").tobytes()).decode()
        frames.append(dict(images=list(map(png,images)),pose=pose.tolist(),data=payload,
                           score=summary(z,c,k,truth).get("0-8 m at 0.12")))
    if len(records)!=18:
        raise ValueError("Incomplete six-reef stereo bench")
    arrays = np.stack(records,axis=1)
    report = dict(overall=summary(*arrays),median_ms=1000*float(np.median(times)),
                  poses=[summary(*(a[i::3] for a in arrays)) for i in range(3)])
    report["sparse"] = dict(n=len(samples),eligible=possible,median_m=float(np.median(samples)),
                            p90_m=float(np.percentile(samples,90)),median_ms=1000*float(np.median(latency)))
    out.with_suffix(".json").write_text(json.dumps(report,indent=2))
    template = Path(__file__).with_name("binocular.html").read_text(encoding="utf8")
    out.with_suffix(".html").write_text(template.replace("/*FRAMES*/",json.dumps(frames)),encoding="utf8")
    print(json.dumps(report["overall"],indent=1),report["median_ms"])


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    render(args.folder,args.output)
