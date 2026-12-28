"""A common slice of Unreal collisions and both estimates for every confident error."""
from pathlib import Path
import argparse,json,base64,io
from functools import lru_cache
import numpy as np
import torch
from PIL import Image,ImageFont,ImageDraw
from reliability import Reliability,prior,enrich


@lru_cache(None)
def font(n,bold=False):
    return ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",n)


def card(seed,cell,truth,p,q,data,y,a,b,volume,far):
    size,t = float(cell[3]),int(cell[4])
    centre = np.floor(cell[:3]/size).astype(int)
    mask = (data[:,4]==t)&(data[:,3]==size)&(np.floor(data[:,1]/size)==centre[1])
    local = {}
    for k,h,i,j in zip(np.floor(data[mask,:3]/size).astype(int),y[mask],a[mask],b[mask]):
        local[tuple(k)] = (int(h),i,j)
    atlas,offset = (far,[12,20,20]) if size>.4 else (volume,[-8,12,18])
    def actual(k):
        idx = np.array(k)+offset
        if size>.1 and (idx>=0).all() and (idx<atlas.shape).all():
            value = int(atlas[tuple(idx)])
            if k in local:
                assert value==local[k][0]
            return value
        return local[k][0] if k in local else None
    canvas = Image.new("RGB",(1260,620),"#081824")
    draw = ImageDraw.Draw(canvas)
    white,gray,teal,red,gold = "#edf6ff","#aec4d4","#57ddc6","#ff756b","#ffcc70"
    def text(x,y,label,n=17,c=white,bold=False):
        draw.text((x,y),label,font=font(n,bold),fill=c)
    text(32,20,"Where the fish misread the reef",32,white,True)
    text(32,72,f"Reef {seed}     /     {t*.05:.2f} s     /     Side slice at y = {cell[1]:+.3f} m     /     {size*100:.0f} cm cells",19,gray)
    text(32,109,f"Selected cell     x = {cell[0]:+.3f} m     z = {cell[2]:+.3f} m relative to the starting pose",16,gray)
    for n,title in enumerate(["Unreal collision geometry","Original estimate","Trained estimate"]):
        x = 32+407*n
        text(x,159,title,21,white,True)
        for u in range(-12,13):
            for v in range(-8,9):
                k = tuple(centre+[u,0,v])
                h = actual(k)
                estimate = local.get(k)
                color = "#10212d"
                if n==0 and h is not None:
                    color = "#e6bc81" if h else "#164c57"
                if n and estimate is not None:
                    prob = estimate[n]
                    color = "#164c57" if prob<.5 else "#e6bc81"
                    if .125<prob<.875:
                        color = "#23505c" if prob<.5 else "#826f56"
                    elif (prob>=.5)!=h:
                        color = red
                    else:
                        color = teal if not h else gold
                i,j = x+(u+12)*15,204+(8-v)*15
                draw.rectangle((i,j,i+13,j+13),fill=color)
        i,j = x+180,324
        draw.rectangle((i-3,j-3,i+16,j+16),outline=white,width=2)
        draw.line((i+7,299,i+7,316),fill=white,width=2)
        draw.line((i+7,346,i+7,363),fill=white,width=2)
        if n==0:
            text(x,477,"Blocked" if truth else "Open water",21,gold if truth else teal,True)
        else:
            prob = p if n==1 else q
            err = (prob>=.5)!=truth
            confident = max(prob,1-prob)>=.875
            tag = "Confident error" if err and confident else "Correct" if not err else "Uncertain error"
            text(x,477,f"{prob:.1%} blocked   /   {tag}",18,red if err and confident else gray if err else teal,True)
    for i,(name,color) in enumerate([("No data","#233749"),("Free","#23505c"),("Blocked","#e6bc81"),("Confident error",red)]):
        x = (33,193,313,467)[i]
        draw.rectangle((x,541,x+14,555),fill=color)
        text(x+23,535,name,16,gray)
    text(32,579,"White box marks the same cell in all views. Confidence cutoff is 87.5%. Scores use the same camera observations.",16,gray)
    return canvas,sum(abs(int(k[0])-centre[0])<=12 and abs(int(k[2])-centre[2])<=8 for k in local)


def gallery(folder,atlas_dir,ck,out):
    torch.set_num_threads(1)
    model = Reliability(torch.load(ck,map_location="cpu",weights_only=True)["reliability"])
    pages = []
    for path in sorted(folder.glob("*.npz")):
        with np.load(path) as item,np.load(atlas_dir/path.name) as atlas:
            d,y = enrich(item["data"]),item["y"]
            a,b = prior(d[:,5]),model.predict(d[:,6:])
            err = lambda p: ((p>=.875)&(y==0))|((p<=.125)&(y==1))
            for i in np.where(err(a)|err(b))[0]:
                image,n = card(path.stem,d[i],y[i],a[i],b[i],d,y,a,b,item["volume"],atlas["far"])
                buf = io.BytesIO()
                image.save(buf,"PNG")
                name = "Missed reef" if y[i] else "False obstacle"
                pages.append((int(n),name,bool(err(b)[i]),bool((b[i]>=.5)==y[i]),base64.b64encode(buf.getvalue()).decode()))
    pages.sort(key=lambda v:v[0],reverse=True)
    out.with_suffix(".png").write_bytes(base64.b64decode(pages[0][4]))
    print("Error examples",len(pages))
    html = """<!doctype html><meta charset=utf-8><title>Colony | Reef audit</title>
<style>body{background:#081824;color:#edf6ff;font:16px system-ui;margin:0}main{max-width:1260px;margin:auto}nav{display:flex;flex-wrap:wrap;align-items:center;gap:15px;background:#153446;padding:16px}select,button{background:#27536a;color:white;border:0;padding:9px;font:inherit;border-radius:5px}img{width:100%}input{accent-color:#57ddc6;flex:1}</style>
<main><nav><select id=kind><option>All errors</option><option>False obstacle</option><option>Missed reef</option><option>Still confident after training</option><option>Corrected classification</option></select><button id=prev>Previous</button><input aria-label="Example" type=range min=0 value=0 id=step><button id=next>Next</button><output id=count></output></nav><img id=view alt="Three matched reef slices"></main>
<script>const pages=DATA;
const el=id=>document.getElementById(id),slider=el('step')
let rows
function show(i){slider.value=(i+rows.length)%rows.length;const r=rows[+slider.value];el('count').textContent=(+slider.value+1)+' / '+rows.length+'   '+r[1];el('view').src='data:image/png;base64,'+r[4]}
function change(){const k=el('kind');rows=pages.filter(r=>k.selectedIndex===0||(k.selectedIndex===3?r[2]:k.selectedIndex===4?r[3]:r[1]===k.value));slider.max=rows.length-1;show(0)}
el('kind').onchange=change;el('prev').onclick=()=>show(+slider.value-1);el('next').onclick=()=>show(+slider.value+1);slider.oninput=()=>show(+slider.value);change()</script>"""
    out.write_text(html.replace("DATA",json.dumps(pages)),encoding="utf8")


if __name__=="__main__":
    ap = argparse.ArgumentParser()
    for name in ("folder","atlas_dir","ck","out"):
        ap.add_argument(name,type=Path)
    gallery(**vars(ap.parse_args()))
