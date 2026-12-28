"""Compare matched swims, recovery and the learned attention timeline."""
import argparse
from collections import Counter
import json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from score_reacquire import comparison


def render(paths,out,conflict=False):
    groups = comparison(paths)
    valid = set.intersection(*[{s for s,r in g.items() if r["eligible"]} for g in groups])
    traces = {}
    for path in paths[-1].glob("gaze-*-learned.json"):
        item = json.loads(path.read_text())
        traces[item["seed"]] = item["diagnostic"]
    modes = Counter(r["focus"] for rows in traces.values() for r in rows)
    print("Decision frames",dict(modes))
    print("Full cycle p95",np.percentile([r["cycle_ms"] for rows in traces.values() for r in rows],95))
    canvas = Image.new("RGB",(1260,932),"#0e1c29")
    draw = ImageDraw.Draw(canvas)
    white,muted = "#edf6fa","#a6bfd0"
    colors = dict(path="#73b5ff",watch="#ffca67",pursue="#4fddba",escape="#ff806d")
    def text(x,y,label,size=18,color=white,bold=False):
        font=ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)
        draw.text((x,y),label,font=font,fill=color)
    text(45,25,"When does the fish pursue the sphere?",35,white,True)
    text(46,83,f"{len(traces)} paired reefs    /    Clean arrivals finish within 60 cm without coral contact    /    {len(valid)} verified loss events",19,muted)
    for x,title in zip([45,455,605,735,916,1085],["Controller","Reached","Clean","Contacts","Found again","p95 time"]):
        text(x,147,title,18,muted,True)
    titles = (["Decisions off","Original attention","Fine-tuned attention"] if conflict else
              ["Previous checkpoint","Retrained, decisions off","Retrained, decisions on"])
    for i,(group,title) in enumerate(zip(groups,titles)):
        y = 190+55*i
        draw.rectangle((38,y,1214,y+49),fill="#142a3c" if i<2 else "#1b3945")
        text(46,y+9,title,21,white,True)
        counts = [sum(r[key] for r in group.values()) for key in ("arrival","clean","hits")]
        found = sum(group[s]["end"] is not None for s in valid)
        ms = np.percentile(np.concatenate([r["control"] for r in group.values()]),95)
        for x,v in zip([455,605,735,916,1085],[*counts,f"{found}/{len(valid)}",f"{ms:.1f} ms"]):
            text(x,y+9,str(v),20,white,True)
    text(46,389,"Decisions during each swim",24,white,True)
    for i,(key,label) in enumerate(zip(colors,["Path","Watch target","Pursue","Escape"])):
        x = [558,693,904,1065][i]
        draw.rectangle((x,402,x+16,418),fill=colors[key])
        text(x+25,395,label)
    length = max(len(t) for t in traces.values())
    scale = 769/length
    for t in range(0,length,40):
        x = 210+t*scale
        draw.line((x,473,x,840),fill="#35516a")
        text(x-8,447,f"{t//20} s",16,muted)
    text(46,447,"Reef seed",16,muted)
    text(1008,447,"Result",16,muted)
    for i,(seed,rows) in enumerate(sorted(traces.items())):
        y = 489+i*45
        text(46,y-2,str(seed),18)
        for j,r in enumerate(rows):
            x = 210+j*scale
            draw.rectangle((x,y,210+(j+1)*scale,y+21),fill=colors[r["focus"]])
        result = groups[-1][seed]
        status = "Clean arrival" if result["clean"] else "Arrival" if result["arrival"] else "Miss"
        if result["hits"]:
            status += f'  /  {result["hits"]} contact' + ("s" if result["hits"]>1 else "")
        text(1008,y-2,status,18)
    text(46,865,"Each color shows the selected priority. The collision planner and motor controller remain active throughout.",18,muted)
    out.parent.mkdir(parents=True,exist_ok=True)
    canvas.save(out)


if __name__=="__main__":
    p = argparse.ArgumentParser()
    p.add_argument("paths",nargs=3,type=Path)
    p.add_argument("out",type=Path)
    p.add_argument("--conflict",action="store_true")
    render(**vars(p.parse_args()))
