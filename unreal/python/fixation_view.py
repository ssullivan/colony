"""Export real stereo frames for a coordinated inspection without simulator state."""
from pathlib import Path
import argparse
import json
from base64 import b64encode
from io import BytesIO
import numpy as np
from PIL import Image


def export(folder,out):
    clips = []
    for p in sorted(folder.glob("gaze-*-learned.json")):
        data = json.loads(p.read_text())
        rows = data["diagnostic"]
        eyes = np.load(p.with_suffix(".npy"),mmap_mode="r")
        for i,r in enumerate(rows):
            if not r.get("sidestep") or r["sidestep"]["start"]!=i:
                continue
            frames = []
            for j in range(max(0,i-9),min(len(rows),i+22)):
                row = rows[j]
                move = row.get("sidestep") or {}
                fix = row.get("fix") or {}
                buf = BytesIO()
                Image.fromarray(np.concatenate(eyes[j],axis=1)).save(buf,"PNG")
                frames.append(dict(t=j-i,png=b64encode(buf.getvalue()).decode(),
                    gaze=row["pose"],phase=fix.get("end",fix.get("phase","swim")),
                    pixel=fix.get("pixel"),error=fix.get("error"),
                    baseline=fix.get("baseline"),offset=move.get("offset"),power=move.get("demand",0)))
            clips.append(dict(seed=data["seed"],start=i,frames=frames))
    if not clips:
        raise ValueError("No coordinated strokes")
    clips.sort(key=lambda c:-sum(f["baseline"] is not None for f in c["frames"]))
    out.write_text(HTML.replace("__CLIPS__",json.dumps(clips)),encoding="utf8")


HTML = """<!doctype html><meta charset="utf-8"><title>Colony · Stereo fixation</title>
<style>
*{box-sizing:border-box}body{background:#07151f;color:#edf6fb;margin:4vh auto;width:min(96vw,1000px);font:16px system-ui}
header,nav,section{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
h1{margin:0 auto 0 0;font-size:26px}p,small{color:#a3bfd0}b{color:#63ecd7}
figure{position:relative;margin:0}img{display:block;width:100%}svg{position:absolute;inset:0;width:100%}
section{justify-content:space-between;background:#122b3b;padding:14px;line-height:1.55;font-variant-numeric:tabular-nums}
nav{padding:18px 0}button,select{background:#203f54;color:white;border:none;padding:9px 13px;border-radius:6px;font:inherit}
input{flex:1;accent-color:#63ecd7}label{display:inline-block;width:50%;padding:10px 0}output{min-width:68px}
</style><header><h1>Stereo fixation</h1><select id="reef" aria-label="Stroke"></select></header>
<p>Recorded monochrome vision · Pink marks the estimated patch in the left eye. Crosshairs mark image centers.</p>
<label>Left eye</label><label>Right eye</label>
<figure><img id="eyes" alt="Synchronized fish cameras"><svg viewBox="0 0 512 256" fill="none" stroke-width="1">
<path d="M256 0V256" stroke="#07151f" stroke-width="3"/>
<path d="M122 128h12M128 122v12M378 128h12M384 122v12" stroke="#63ecd7"/>
<circle id="mark" r="7" stroke="#ff62ad" stroke-width="1.6"/></svg></figure>
<section id="stats"></section>
<nav><button id="pause">Pause</button><input id="seek" aria-label="Frame" type="range" min="0"><output id="time"></output>
<select id="rate" aria-label="Speed"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1">1×</option></select></nav>
<small>Time is relative to stroke onset. Positive fin demand and body displacement indicate rightward movement. Camera baseline measures travel across the original line of sight, including forward swimming. A ring is an estimate, not proof of a match.</small>
<script>
const clips=__CLIPS__, el=id=>document.getElementById(id), list=el('reef'), seek=el('seek')
clips.forEach((c,i)=>list.add(new Option('Reef '+c.seed+'  ·  tick '+c.start,i)))
let run=true
function show(i){
 const frames=clips[+list.value].frames
 seek.max=frames.length-1
 const f=frames[i%frames.length]
 seek.value=i%frames.length
 el('eyes').src='data:image/png;base64,'+f.png
 const m=el('mark')
 m.style.display=f.pixel?'':'none'
 if(f.pixel){m.setAttribute('cx',f.pixel[0]);m.setAttribute('cy',f.pixel[1])}
 el('time').textContent=(f.t*.05).toFixed(2)+' s'
 const cm=x=>x==null?'—':(x*100).toFixed(1)+' cm'
 el('stats').innerHTML=[['Phase',f.phase],['Fin demand',Math.round(100*f.power)+'%'],['Body shift',cm(f.offset)],['Camera baseline',cm(f.baseline)],['Gaze error',f.error==null?'—':Math.round(f.error)+' px'],['Yaw / pitch',f.gaze.map(x=>Math.round(x)+'°').join(' / ')]].map(([k,v])=>'<div>'+k+'<br><b>'+v+'</b></div>').join('')
}
function play(x){run=x;el('pause').textContent=x?'Pause':'Play'}
list.onchange=()=>show(0)
el('pause').onclick=()=>play(!run)
seek.oninput=()=>{play(false);show(+seek.value)}
function tick(){if(run)show(+seek.value+1);setTimeout(tick,50/+el('rate').value)}
show(0);setTimeout(tick,200)
</script>"""


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("out",type=Path)
    export(**vars(parser.parse_args()))
