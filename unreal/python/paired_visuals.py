"""Recognition study plots, computed solely from saved exposures and scores."""
import argparse
from pathlib import Path
import json
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from projection import Vision,rectilinear_uv_to_retinal_uv


def canvas(w,h):
    img=Image.new("RGB",(w,h),"#081822")
    draw=ImageDraw.Draw(img)
    def label(x,y,title,size=18,color="#c7dfeb"):
        draw.text((x,y),title,font=ImageFont.truetype("segoeui.ttf",size),fill=color)
    return img,draw,label


def sphere_sheet(root,out):
    views=[root/m for m in ('uniform','warped')]
    eyes=[np.load(v/'eyes.npy',mmap_mode='r') for v in views]
    cfg=Vision(**json.loads((views[1]/'vision.json').read_text()))
    occlusion=np.load(views[0]/'blocked.npy')/128
    rows=json.loads((root/'rows.json').read_text())
    img,d,text=canvas(928,1065)
    text(26,18,'Same pose, two projections',30,'white')
    text(26,67,'Regular camera',19)
    text(316,67,'Warped retina',19)
    text(606,67,'Warped without target',19)
    for row,(name,small,outer,blocked) in enumerate([
        ('Small sphere',True,False,False),('Peripheral sphere',False,True,False),
        ('Partial occlusion',False,False,True)]):
        i=next(j for j,r in enumerate(rows) if r['split']=='test' and
               (r['small'],r['outer'],r['partial'])==(small,outer,blocked)
               and ((.30<=occlusion[j]<=.6) if blocked else occlusion[j]==0))
        r=rows[i]
        top=112+row*310
        text(26,top-7,f"{name}    /    reef {r['reef']}    /    {occlusion[i]:.0%} blocked",17,'#8cead4')
        uv=(np.array([r['x'],r['y']])+.5)/256
        for j in range(3):
            x=26+290*j
            view=Image.fromarray(eyes[min(j,1)][i,int(j==2)]).convert('RGB')
            img.paste(view,(x,top+24))
            if j!=2:
                u,v=256*(uv if j==0 else rectilinear_uv_to_retinal_uv(uv,cfg))
                a=x+u
                b=top+24+v
                for angle in (0,90,180,270):
                    d.arc((a-17,b-17,a+17,b+17),angle+18,angle+72,fill='#ffca69',width=2)
    text(26,1031,'Gold brackets mark the projected center for inspection. The model receives only the unmarked image.',15)
    img.save(out)


def reef_sheet(root,out):
    views=[np.load(root/m/'crops.npy',mmap_mode='r') for m in ('uniform','warped')]
    rows=json.loads((root/'rows.json').read_text())
    img,d,text=canvas(1030,882)
    text(26,17,'Reef classification    /    held-out structures',30,'white')
    names=['Branching coral','Plate coral','Sea fan','Boulder','Rock arch']
    for k,name in enumerate(names):
        text(146+176*k,77,name,17)
    for i,(name,small,outer,partial) in enumerate([('Near',False,False,False),('Distant',True,True,False),
                                                   ('Occluded',False,True,True)]):
        for j in range(2):
            y=118+i*247+j*113
            text(20,y+24,name,16,'#8cead4')
            text(20,y+50,['Regular','Warped'][j],16)
            for k in range(5):
                idx=next(n for n,r in enumerate(rows) if r['identity']==34 and r['kind']==k and
                         (r['small'],r['outer'],r['partial'])==(small,outer,partial))
                img.paste(Image.fromarray(views[j][idx]).resize((104,104)),(148+176*k,y))
    text(25,849,'A single pose per class and condition. The classifier receives 64 x 64 monochrome crops.',16)
    img.save(out)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('root',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--reef',action='store_true')
    args=ap.parse_args()
    (reef_sheet if args.reef else sphere_sheet)(args.root,args.out)
