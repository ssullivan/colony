"""Live observer for a school run. Frame files are output only."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache


def record(folder,frame,fish,eye):
    m = fish.spatial
    if m is None:
        return
    inspect = getattr(m,"inspect",None)
    fix = getattr(getattr(inspect,"fix",None),"stats",None) or {}
    move = getattr(getattr(fish,"stepper",None),"stats",None)
    path = folder/"frames"/f"{frame:08}.npz"
    cells = [np.column_stack((xyz,w,age,np.full(len(w),i))) for i,(xyz,w,age) in enumerate(m.cells)]
    with path.with_suffix(".tmp").open("wb") as f:
        np.savez(f,eye=eye,fix_pixel=fix.get("pixel",[]),fix_status=fix.get("end",fix.get("phase","")),
                 fix_base=fix.get("baseline",0.),maneuver=[move["side"],move["offset"],not move["demand"]] if move else [],detail=inspect.detail if inspect else np.empty((0,5)),
                 inspect=inspect.target if inspect and inspect.target is not None else np.empty(0),
                 angle=inspect.angle if inspect else 0.,
                 sites=fish.odom.sites.numpy() if getattr(fish,"scout",None) else np.empty((0,2)),cells=np.concatenate(cells).astype(np.float32),pos=m.pos,
                 heading=m.R[:,0],nodes=m.nodes,edges=np.array(list(m.links),dtype=int).reshape(-1,2),
                 danger=m.hazards,route=m.route if m.route is not None and not fish.escape.phase else np.empty((0,3)),
                 landmarks=np.concatenate(list(m.features.values())) if m.features else np.empty((0,3)),
                 seed=fish.seed,t=m.tick,mode=fish.focus.mode,contacts=fish.contacts)
    path.with_suffix(".tmp").replace(path)


@lru_cache(None)
def font(size,bold):
    return ImageFont.truetype("segoeuib.ttf" if bold else "segoeui.ttf",size)


def render(path,live=False):
    with np.load(path) as data:
        a = dict(data)
    canvas = Image.new("RGB",(1200,696),"#081721")
    draw = ImageDraw.Draw(canvas)
    white,gray,mint,amber,blue = "#edf6fc","#9db5c5","#52e5c2","#ffbf72","#88baff"
    def text(x,y,s,size=16,c=white,b=False):
        draw.text((x,y),s,fill=c,font=font(size,b))
    text(28,17,"Spatial memory",30,white,True)
    text(284,30,"LIVE" if live else "REPLAY",16,mint,True)
    text(451,26,f"Reef {a['seed']}      /      {float(a['t'])*.05:.2f} s      /      {str(a['mode']).upper()}      /      {int(a['contacts'])} contacts",18,gray)
    text(28,87,"Unreal   /   left eye",19,white,True)
    text(484,87,"What the fish remembers",19,white,True)
    text(965,90,"1 m grid  ·  start frame",15,gray)
    canvas.paste(Image.fromarray(a["eye"]).resize((424,424)),(28,127))
    if "sites" in a and len(a["sites"]):
        for i,(x,y) in enumerate(a["sites"]):
            u,v = 28+x*424/256,127+y*424/256
            draw.ellipse((u-3,v-3,u+3,v+3),outline=blue if i<33 else mint,width=2)
        text(243,89,"33 fixed",15,blue)
        text(333,89,"16 adaptive",15,mint)
    if "fix_pixel" in a and a["fix_pixel"].size:
        x,y = a["fix_pixel"]*424/256+[28,127]
        draw.ellipse((x-12,y-12,x+12,y+12),outline="#ff89bf",width=2)
        draw.line((234,339,246,339),fill=white,width=1)
        draw.line((240,333,240,345),fill=white,width=1)
    cells = a["cells"]
    xyz,w,age = cells[:,:3],cells[:,3],cells[:,4]
    for k,(axis,title) in enumerate([(1,"TOP    + right ↓"),(2,"SIDE    + up ↑")]):
        panel = Image.new("RGB",(688,204),"#102534")
        pen = ImageDraw.Draw(panel)
        center = a["pos"].copy()
        center[0] = max(center[0]-.7,3.)
        scale = 52
        def project(v):
            return (v[...,[0,axis]]-center[[0,axis]])*[scale,scale if axis==1 else -scale]+[344,102]
        origin = project(np.zeros(3))
        for u in range(round(origin[0])%scale,688,scale):
            pen.line((u,0,u,204),fill="#1d3846")
        for v in range(round(origin[1])%scale,204,scale):
            pen.line((0,v,688,v),fill="#1d3846")
        def dots(points,r,color):
            for u,v in project(points):
                if -r<=u<=688+r and -r<=v<=204+r:
                    pen.ellipse((u-r,v-r,u+r,v+r),fill=color)
        dots(xyz[w<-.2],1,"#255061")
        dots(a["landmarks"],2,"#695744")
        dots(xyz[(w>.2)&(w<=1.35)],1.6,"#947455")
        dots(xyz[(w>1.35)&(age>9)],3,amber)
        dots(xyz[(w>1.35)&(age<=9)],3,"#fff1c7")
        if "detail" in a:
            detail = a["detail"]
            for (u,v),size,vote in zip(project(detail[:,:3]),detail[:,3],detail[:,4]):
                r = max(1.5,size*scale*.4)
                pen.rectangle((u-r,v-r,u+r,v+r),outline="#ff89bf" if vote>0 else "#5384a8")
            if a["inspect"].size:
                u,v = project(a["inspect"])
                pen.line([tuple(project(a["pos"])),(u,v)],fill="#d780ad")
                pen.ellipse((u-10,v-10,u+10,v+10),outline="#ff89bf",width=2)
        nodes = project(a["nodes"])
        for i,j in a["edges"]:
            pen.line([tuple(nodes[i]),tuple(nodes[j])],fill=blue,width=2)
        for (u,v),danger in zip(nodes,a["danger"]):
            pen.ellipse((u-4,v-4,u+4,v+4),fill="#102534",outline="#ff695e" if danger else blue,width=2)
        if len(a["route"]):
            pen.line([tuple(p) for p in project(a["route"])],fill=mint,width=3)
        p = project(a["pos"])
        d = project(a["pos"]+a["heading"])-p
        d /= max(np.linalg.norm(d),1.)
        side = np.array([-d[1],d[0]])
        pen.polygon([tuple(p+d*11),tuple(p-d*8+side*7),tuple(p-d*8-side*7)],fill=mint)
        pen.rectangle((7,6,136,30),fill="#081721")
        pen.text((13,7),title,font=font(14,True),fill=gray)
        canvas.paste(panel,(484,127+k*220))
    text(28,569,f"Places  {len(a['nodes'])}     Links  {len(a['edges'])}     Cells  {len(cells):,}",17,white,True)
    if "fix_status" in a and str(a["fix_status"]):
        status = str(a["fix_status"]).capitalize()
        direction = "" if not a["maneuver"].size else ("left" if a["maneuver"][0]<0 else "right")
        text(28,608,f"{status} {direction}   /   baseline {a['fix_base']*100:.1f} cm",16,"#ff89bf")
    elif "maneuver" in a and a["maneuver"].size:
        side,offset,back = a["maneuver"]
        turn = "Coasting" if back else ("Right" if side>0 else "Left")
        text(28,608,f"Parallax   /   {turn}   /   {offset*100:+.1f} cm",16,"#ff89bf")
    elif "detail" in a and len(a["detail"]):
        label = f"Inspecting at {a['angle']:.1f}°" if a["inspect"].size else "Surveying"
        text(28,608,f"{len(a['detail'])} fine cells    /    {label}",16,"#ff89bf")
    else:
        text(28,608,"Cell sizes     5 cm   /   15 cm   /   50 cm",16,gray)
    for i,(label,color) in enumerate([("Fish & plan",mint),("Visited",blue),("Recent","#fff1c7"),("Memory",amber),("Free rays","#44879c")]):
        x=484+138*i
        draw.ellipse((x,578,x+9,587),fill=color)
        text(x+16,570,label,15,gray)
    text(484,608,"Dark space is unknown. Faint brown points have weaker or older evidence.",15,gray)
    text(28,657,"Fish 01    /    Projections combine all depths. Position is estimated from stereo and inertial sensors.",15,gray)
    return canvas


def export(folder,out):
    """Self-contained replay with the same views and simulated cadence."""
    from io import BytesIO
    from base64 import b64encode
    import json
    frames = sorted((folder/"frames").glob("*.npz"))
    if not frames:
        raise ValueError("No recorded scans")
    with out.open("w",encoding="utf8") as stream:
        stream.write("""<!doctype html><meta charset="utf-8"><title>Colony · Spatial memory</title>
<style>
body{margin:0;background:#081721;color:#edf6fc;font:16px system-ui;display:grid;place-items:center;min-height:100vh}
main{width:min(1200px,100vw,145vh)}img{width:100%;display:block}nav{display:flex;gap:14px;align-items:center;padding:12px 24px;background:#102534}
input{flex:1;accent-color:#52e5c2}button,select{background:#1b4357;color:white;padding:8px 16px;border:0;border-radius:4px;font:inherit}button{min-width:92px;cursor:pointer}
</style><main><img alt="Simulated camera with overhead and side memory projections" id="frame">
<nav><button id="toggle">Pause</button><input type="range" aria-label="Recorded scan" min="0" value="0" id="scrub">
<output id="count"></output><select id="speed" aria-label="Playback speed"><option value=".25">0.25×</option><option value=".5">0.5×</option><option selected value="1">1×</option></select></nav></main>
<script>const frames=[
""")
        for p in frames:
            buf = BytesIO()
            render(p).save(buf,"JPEG",quality=89,subsampling=0)
            stream.write(json.dumps(b64encode(buf.getvalue()).decode("ascii"))+",\n")
        stream.write("""];
const el=id=>document.getElementById(id), slider=el("scrub"), button=el("toggle")
let playing=true
slider.max=frames.length-1
function show(i){
 slider.value=i
 el("frame").src="data:image/jpeg;base64,"+frames[i]
 el("count").textContent=(i+1)+" / "+frames.length
}
function play(value){playing=value;button.textContent=playing?"Pause":"Play"}
button.onclick=()=>play(!playing)
slider.oninput=()=>{play(false);show(+slider.value)}
show(0)
function next(){if(playing)show((+slider.value+1)%frames.length);setTimeout(next,150/+el("speed").value)}
setTimeout(next,150)
</script>""")


def watch(folder):
    import tkinter as tk
    from PIL import ImageTk
    root = tk.Tk()
    root.title("Colony   /   Spatial memory")
    root.configure(bg="#081721")
    view = tk.Label(root,text="Waiting for the first stereo scan…",bg="#081721",fg="white",font=("Segoe UI",14))
    view.pack(fill="both",expand=True)
    bar = tk.Frame(root,bg="#102534")
    bar.pack(fill="x")
    index = tk.IntVar()
    state = dict(mode="Live",last=None)
    frames = []
    def mode(name):
        state["mode"] = name
        if name=="Play" and index.get()>=len(frames)-1:
            index.set(0)
    for name in ("Live","Pause","Play"):
        tk.Button(bar,text=name,command=lambda n=name:mode(n),bg="#173547",fg="white",relief="flat",padx=16).pack(side="left",padx=4,pady=6)
    slider = tk.Scale(bar,orient="horizontal",from_=0,to=1,variable=index,bg="#102534",fg="white",
                      troughcolor="#336678",highlightthickness=0,showvalue=False)
    slider.pack(side="left",fill="x",expand=True,padx=18)
    slider.bind("<ButtonPress-1>",lambda e:mode("Pause"))
    size = min(1.,(root.winfo_screenwidth()-50)/1200,(root.winfo_screenheight()-135)/696)
    root.geometry(f"{int(size*1200)}x{int(size*696)+48}")
    def tick():
        if state["mode"]=="Live":
            frames[:] = sorted((folder/"frames").glob("*.npz"))
            slider.configure(to=max(1,len(frames)-1))
            index.set(max(0,len(frames)-1))
            if (folder/"frames"/"done").exists():
                mode("Play")
        elif state["mode"]=="Play" and frames:
            index.set((index.get()+1)%len(frames))
        key = (index.get(),state["mode"],view.winfo_width(),view.winfo_height())
        if frames and key!=state["last"]:
            image = render(frames[min(index.get(),len(frames)-1)],state["mode"]=="Live")
            image.thumbnail((max(1,key[2]),max(1,key[3])))
            view.photo = ImageTk.PhotoImage(image)
            view.configure(image=view.photo,text="")
            state["last"] = key
        root.after(150,tick)
    tick()
    root.mainloop()


if __name__=="__main__":
    if len(sys.argv)==3:
        export(Path(sys.argv[1]),Path(sys.argv[2]))
    else:
        watch(Path(sys.argv[1]))
