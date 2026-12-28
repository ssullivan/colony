"""Compare fixed and eccentricity-dependent sampling of recorded G8 sensors."""
import argparse
from pathlib import Path
import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont


def sample(frames, mode):
    """Return block means at sensor coordinates and unique samples per eye."""
    if frames.shape[-2:] != (256,256):
        raise ValueError("Expected 256-square sensor data")
    # Allocate entire 8x8 tiles to a band, keeping sampling cells disjoint.
    grid = torch.arange(4,256,8,dtype=torch.float32,device=frames.device)-128
    radius = torch.hypot(grid[:,None],grid[None,:])
    blocks = (torch.bucketize(radius,grid.new_tensor([48,80,112]))
              if mode=="fovea" else torch.full_like(radius,(256,128,64,32).index(mode)))
    cells = frames.float().unfold(-2,8,8).unfold(-2,8,8)
    result = torch.empty_like(cells)
    count = 0
    for band in range(4):
        mask = blocks==band
        if not mask.any():
            continue
        width = 8 >> band
        count += int(mask.sum()) * width**2
        values = cells[...,mask,:,:]
        if band:
            values = torch.nn.functional.avg_pool2d(values.reshape(-1,1,8,8),2**band)
            values = values.reshape(*cells[...,mask,:,:].shape[:-2],width,width)
            values = values.repeat_interleave(2**band,-2).repeat_interleave(2**band,-1)
        result[...,mask,:,:] = values
    return result.transpose(-3,-2).reshape(frames.shape),count


def render(frames,folder):
    folder.mkdir(parents=True,exist_ok=True)
    modes = (256,32,64,128,"fovea")
    ids = [7,89,189,34,67,164]
    names = ["Sphere   /   Bullseye","Five lobes   /   Quadrants","Ring   /   Stripes",
             "Wide oval   /   Bands","Trefoil   /   Bullseye","Spiral flower   /   Spots"]
    selected = torch.tensor(frames)[torch.tensor(ids)-1]
    columns,counts = zip(*(sample(selected,m) for m in modes))
    assert torch.equal(columns[0],selected)
    for index,n in enumerate(modes[:4]):
        k = 256//n
        expected = selected.float().reshape(6,n,k,n,k).mean((2,4))
        torch.testing.assert_close(columns[index][:,::k,::k],expected)
    assert torch.equal(columns[4][:,96:160,96:160],columns[0][:,96:160,96:160])
    assert torch.equal(columns[4][:,:32,:32],columns[1][:,:32,:32])
    # Same angular surround as the original 7x7 filter at 32 samples across.
    def contrast(x):
        import torch.nn.functional as F
        bg = F.avg_pool2d(x[:,None]/255,55,1,27,count_include_pad=False)[:,0]
        diff = x/255-bg
        return 127.5*(1+torch.tanh(diff.sign()*F.relu(diff.abs()-2/255)/(.06+.22*bg)))
    for kind in ("views","detail","contrast"):
        canvas = Image.new("RGB",(1380,110+6*308),"#071c26")
        d = ImageDraw.Draw(canvas)
        def draw(x,y,t,size=20,color="#eef8f7",bold=True,anchor="lm"):
            font=ImageFont.truetype("C:/Windows/Fonts/segoeui"+("b" if bold else "")+".ttf",size)
            d.text((x,y),t,font=font,fill=color,anchor=anchor)
        draw(24,23,"COLONY    /    LEFT EYE                                      1.75 m    /    "+{"views":"FULL FIELD","detail":"2\u00d7 CENTER CROP","contrast":"LOCAL CONTRAST"}[kind],17,"#65e3cd")
        for j,(title,x) in enumerate(zip(("Raw 256 \u00d7 256","32 \u00d7 32","64 \u00d7 64","128 \u00d7 128","Foveated"),columns)):
            left=24+269*j
            draw(left+128,58,title,24,anchor="mm")
            draw(left+128,86,f"{counts[j]:,} samples",17,"#a1c2ce",False,"mm")
            if kind=="detail":
                x = x[:,64:192,64:192].repeat_interleave(2,-2).repeat_interleave(2,-1)
            if kind=="contrast":
                x = contrast(x)
            for i,a in enumerate(x.round().byte().numpy()):
                y=110+308*i
                canvas.paste(Image.fromarray(a),(left,y))
                if j==0:
                    draw(left,y+277,f"{ids[i]:03}",18,"#65e3cd")
                    draw(left+55,y+277,names[i],19)
        canvas.save(folder/f"resolution-{kind}.png")
        if kind=="views":
            canvas.crop((0,0,1380,1030)).save(folder/"resolution-a.png")
            second = Image.new("RGB",(1380,1030),"#071c26")
            second.paste(canvas.crop((0,0,1380,110)))
            second.paste(canvas.crop((0,1034,1380,1954)),(0,110))
            second.save(folder/"resolution-b.png")
    print(list(zip(modes,counts)))


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("frames",type=Path)
    ap.add_argument("output",type=Path)
    args=ap.parse_args()
    torch.set_num_threads(2)
    render(np.load(args.frames),args.output)
