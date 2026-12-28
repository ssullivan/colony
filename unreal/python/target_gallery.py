"""Standalone browser viewer for measured G8 calibration frames."""
import base64
from pathlib import Path
import sys
import numpy as np
import torch
from world import center_surround

PAGE = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Colony · Target atlas</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#081923;color:#e5f7f8;font:16px/1.5 system-ui}
main{max-width:1200px;padding:32px;margin:auto}small{color:#5ee8cd;letter-spacing:.18em}
h1{margin:12px 0 4px;font-weight:540;font-size:36px}p{color:#a9c7d1;margin:4px 0 20px}
select,button{font:inherit;background:#143642;color:inherit;border:1px solid #396371;border-radius:7px;padding:8px;cursor:pointer}
select{margin:6px 14px 6px 4px}button[aria-pressed=true]{border-color:#65ebcd;color:#65ebcd}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:16px}
canvas{width:100%;height:auto;display:block;border-radius:4px;margin-bottom:8px;image-rendering:pixelated}
figure{background:#0d2834;padding:10px;border-radius:8px;margin:0}
nav{margin-bottom:16px}figcaption{font-size:14px}b{font-variant-numeric:tabular-nums;color:#63e3c9;margin-right:8px}
</style>
<main><small>COLONY &nbsp; / &nbsp; SENSOR LAB</small><h1>Target atlas</h1>
<p>192 targets recorded by the left eye in Unreal at 1.75 m from the fish. Compare the same scene at three stages of visual processing.</p>
<nav><label>Shape <select id="form"></select></label>
<button>Raw 256 × 256</button> <button>Network 32 × 32</button> <button>Local contrast</button></nav>
<p id="note"></p><section></section></main>
<script>
const shapes=['Sphere','Tall oval','Wide oval','Egg','Peanut','Trefoil','Four lobes','Five lobes','Six lobes','Scallop','Rounded square','Diamond','Diagonal lobes','Spiral flower','Spiral trefoil','Ring'];
const patterns=['Vertical split','Horizontal split','Vertical bar','Horizontal bar','Quadrants','Diagonal bar','Bullseye','Checks','Vertical stripes','Horizontal stripes','Waves','Spots'];
const frames=atob('DATA'), menu=document.querySelector('select'),buttons=[...document.querySelectorAll('button')];
shapes.forEach((s,i)=>menu.add(new Option(s,i)));
let mode=0;
function show(m){
 mode=m;
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===m)));
 document.querySelector('#note').textContent=['Original grayscale sensor values.','Average of each 8 × 8 block, rounded to display.','Mid-gray is neutral. Brighter and darker patches show opposite contrast responses.'][m];
 const grid=document.querySelector('section');grid.replaceChildren();
 for(let k=0;k<12;k++){
  const i=Number(menu.value)*12+k,n=m?32:256,start=[0,192*65536,192*(65536+1024)][m]+i*n*n;
  const fig=document.createElement('figure'),c=document.createElement('canvas'),cap=document.createElement('figcaption');
  c.width=n;c.height=n;const ctx=c.getContext('2d'),im=ctx.createImageData(n,n);
  for(let j=0;j<n*n;j++){let v=frames.charCodeAt(start+j);im.data.fill(v,j*4,j*4+3);im.data[j*4+3]=255}
  ctx.putImageData(im,0,0);
  cap.innerHTML='<b>'+String(i+1).padStart(3,'0')+'</b>'+patterns[k];
  fig.append(c,cap);grid.append(fig);
 }
}
menu.onchange=()=>show(mode);buttons.forEach((b,i)=>b.onclick=()=>show(i));show(0);
</script></html>"""

if __name__=="__main__":
    torch.set_num_threads(1)
    raw = np.load(sys.argv[1])
    assert raw.shape==(192,256,256) and raw.dtype==np.uint8
    reduced = torch.tensor(raw).float().reshape(192,32,8,32,8).mean((2,4))
    local = center_surround(reduced[:,None]/255)
    data = raw.tobytes()+reduced.round().byte().numpy().tobytes()
    data += ((local+1)*127.5).round().byte().numpy().tobytes()
    Path(sys.argv[2]).write_text(PAGE.replace("DATA",base64.b64encode(data).decode()),encoding="utf-8")
