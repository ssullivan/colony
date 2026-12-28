"""Self-contained frame-by-frame comparison of recorded Unreal retinal images."""
import argparse
import base64
from io import BytesIO
import json
import numpy as np
from pathlib import Path
from PIL import Image
from score_coral import paired,labels


def render(folder,output):
    trials = paired(folder,12)
    truth = labels(folder)
    items = []
    for name,pair in trials.items():
        seed,side,speed = name.split("_")
        item = dict(seed=seed,side="Left" if side=="-1" else "Right",speed=speed,
                    start=pair["memory"]["start"],end=pair["memory"]["end"])
        for mode in ("original","memory"):
            rows = json.loads((folder/f"{name}_{mode}.json").read_text())
            frames = np.load(folder/f"{name}_{mode}.npy")
            assert len(rows)==len(frames)
            images = []
            for frame in frames:
                buf = BytesIO()
                Image.fromarray(frame).save(buf,format="PNG")
                images.append(base64.b64encode(buf.getvalue()).decode("ascii"))
            item[mode] = dict(images=images,angle=[r["pose"] for r in rows],error=pair[mode]["error"])
        item["actual"] = [truth[r["ack"]] for r in rows]
        items.append(item)
    output.write_text(PAGE.replace("TRIAL_DATA",json.dumps(items,separators=(",",":"))),encoding="utf-8")


PAGE = """<!doctype html><html lang=en><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>Coral crossings</title>
<style>
body{margin:3vh auto;padding:0 4vw;max-width:940px;background:#081d2b;color:#effafa;font:17px/1.45 Segoe UI,sans-serif}
h1{margin:0;font-size:32px}p{color:#bbd4df}section{display:flex;gap:3%;margin:18px 0}article{width:48.5%}
img{display:block;width:100%}.eye{position:relative;margin:6px 0}.eye:after{content:"+";color:#48ffdf;position:absolute;left:50%;top:50%;transform:translate(-50%,-52%);font-size:30px;text-shadow:0 1px 3px black}
select,button{font:inherit;border:none;background:#d8f2f6;color:#103041;padding:7px 12px;border-radius:6px;margin:3px;cursor:pointer}
input{width:100%;accent-color:#4de3cc}b{color:#63ecd5}small{display:block;color:#c8dbe7}#status{margin:8px 0}
</style>
<h1>Anticipating the sphere behind coral</h1>
<p>Recorded left-eye views at 20 Hz. The cross marks the center of gaze. Both fish receive the same crossing.</p>
<select id="trial" aria-label="Crossing"></select>
<button id="play">Play</button><button id="before">Last hidden frame</button>
<div id="status"></div><input id="frame" aria-label="Frame" type="range" min="0" step="1">
<section><article>Original checkpoint<div class="eye"><img alt="Original eye"></div><small></small></article>
<article><b>Predictive gaze</b><div class="eye"><img alt="Predictive eye"></div><small></small></article></section>
<p id="score"></p><p>Exit error compares gaze 50 ms before return with the target center at first reappearance. The simulator supplies target direction for scoring only. A negative yaw means left.</p>
<script>
const trials=TRIAL_DATA;
const pick=document.querySelector('#trial'), slider=document.querySelector('#frame'), play=document.querySelector('#play');
let t,timer;
trials.forEach((r,i)=>pick.add(new Option((i+1)+' / '+r.side+' start / '+r.speed+' cm/s / reef '+r.seed,i)));
function draw(){
 const i=+slider.value, a=t.actual[i],ms=50*(i-t.end);
 document.querySelector('#status').textContent=(ms>0?'+':'')+ms+' ms from return   ?   '+(a[0]===512?'Fully hidden':a[0]?'Partly blocked':'Clear')+'   ?   Target yaw '+a[1].toFixed(1)+'?';
 document.querySelectorAll('article').forEach((el,k)=>{
 const m=k?t.memory:t.original;
 el.querySelector('img').src='data:image/png;base64,'+m.images[i];
 el.querySelector('small').textContent='Yaw '+m.angle[i][0].toFixed(1)+'?   /   Pitch '+m.angle[i][1].toFixed(1)+'?';
 });
}
function stop(){clearInterval(timer);timer=null;play.textContent='Play'}
function before(){stop();slider.value=t.end-1;draw()}
pick.onchange=()=>{t=trials[+pick.value];slider.max=t.actual.length-1;
 document.querySelector('#score').textContent='Exit error    ?    Original '+t.original.error+'?    /    Predictive '+t.memory.error+'?';before()};
slider.oninput=()=>{stop();draw()};
document.querySelector('#before').onclick=before;
play.onclick=()=>{if(timer){stop();return}if(+slider.value===t.end-1||+slider.value>=+slider.max)slider.value=0;
 play.textContent='Pause';draw();timer=setInterval(()=>{if(+slider.value>=+slider.max){stop();return}slider.stepUp();draw()},50)};
pick.onchange();
</script></html>"""


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder",type=Path)
    p.add_argument("output",type=Path)
    args = p.parse_args()
    render(args.folder,args.output)
