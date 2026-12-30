"""Offline reference integration and binocular optical chart diagnostics."""
import argparse
import json
from pathlib import Path
import numpy as np
import torch
from torch.nn.functional import grid_sample
from PIL import Image, ImageDraw, ImageFont
from binocular import estimate, Rig
from compare_vision import sample
from projection import (Vision, retinal_pixel_to_camera_ray, retinal_uv_to_rectilinear_uv,
                         rectilinear_uv_to_retinal_uv, rectify)

xy = np.indices((256,256))[::-1].transpose(1,2,0)
uv = (xy+.5)/256


def slopes(cfg):
    r = abs(2*uv-1)
    term = (1-cfg.scale)*r.max(-1)**(cfg.exponent-1)
    return cfg.scale+term, cfg.scale+cfg.exponent*term


def reference(raw, cfg, srgb=True):
    # Integrate in pixel space, linear filtering in texture space.
    x = torch.tensor(raw[..., :2], dtype=torch.float32).permute(0,3,1,2)/255
    if srgb:
        x = torch.where(x <= .04045, x/12.92, ((x+.055)/1.055)**2.4)
    t, r = slopes(cfg)
    order = abs(uv[...,0]-.5)>abs(uv[...,1]-.5)
    taps = np.ceil(cfg.source/512*np.stack([np.where(order,r,t),np.where(order,t,r)],-1)).clip(1,12).astype(int)
    out = np.zeros((2,256,256))
    for a,b in np.unique(taps.reshape(-1,2),axis=0):
        mask = (taps==[a,b]).all(-1)
        offset = (np.indices((b,a))[::-1].reshape(2,-1).T+.5)/[a,b]
        coords = retinal_uv_to_rectilinear_uv((xy[mask,None,:]+offset)/256,cfg)
        grid = torch.tensor(coords*2-1,dtype=torch.float32)[None].expand(2,-1,-1,-1)
        val = grid_sample(x,grid,padding_mode='border',align_corners=False)
        if srgb:
            val = torch.where(val<.0031308,val*12.92,1.055*val.pow(1/2.4)-.055)
        out[:,mask] = ((.4*val[:,0]+.6*val[:,1]).mean(-1)*255).numpy()
    return out.round()


def load(folder):
    stats = json.loads((folder/'stats.json').read_text())
    return Vision(**stats['vision']), np.load(folder/'pair.npz'), stats


def optical_metrics(eyes,cfg):
    # Count bright runs in a calibrated 30 cm segment of the 0.75 cm stripe band.
    # 20 periods of 1.5 cm each. Use nearest sensor values, no superresolution.
    from projection import camera_ray_to_retinal_pixel
    y = np.linspace(-15.35,14.65,1501)
    rays = np.stack([0*y+199.8,y+3,0*y-5.5],-1)
    ij = camera_ray_to_retinal_pixel(rays,cfg).round().astype(int)
    line = eyes[0,ij[:,1],ij[:,0]]
    bright = line>140
    counts = int(np.count_nonzero(bright[1:]&~bright[:-1]))
    signals = []
    for Y,Z in [(-46.5,-39.5),(45.5,-39.5),(41,27),(-106,-18),(106,-18)]:
        for side in (-3,3):
            center = camera_ray_to_retinal_pixel([140,Y-side,Z],cfg)
            dist = np.linalg.norm(xy-center,axis=-1)
            eye = eyes[int(side>0)]
            signals.append(int(eye[dist<2].max())-int(np.median(eye[(dist>=5)&(dist<7)])))
    return counts, signals


def score(folder):
    cfg, data, stats = load(folder)
    eyes = data['eyes']
    assert eyes.shape==(2,256,256) and eyes.dtype==np.uint8
    if cfg.mode=='warped':
        raw = np.stack([np.fromfile(folder/f'eye-{i}.bgra',np.uint8).reshape(cfg.source,cfg.source,4) for i in range(2)])
        diff = abs(reference(raw,cfg,stats['srgb'])-eyes)
        stats['cpu_error'] = [diff.mean(),np.quantile(diff,.99),diff.max()]
    rays = retinal_pixel_to_camera_ray(xy,cfg)
    y = rays[None,...,1]*199.8+np.array([-3,3])[:,None,None]
    z = rays[None,...,2]*199.8
    contrast = []
    for i,w in enumerate([.5,.75,1.,1.25]):
        region = (abs(y)<18)&(abs(z-(-15.5+10*i))<3.5)
        positive = (y+45)%(2*w)<w
        contrast.append(float(eyes[region&positive].mean()-eyes[region&~positive].mean()))
    stats['stripe_contrast'] = contrast
    stats['periods'],stats['probe_response'] = optical_metrics(eyes,cfg)
    if 'motion' not in stats:  # Early version of the chart lacked outer probes.
        stats['probe_response'] = stats['probe_response'][:6]
    print('Period count and probe contrast',stats['periods'],stats['probe_response'])
    rect = rectify(eyes,cfg)
    depth,conf,_ = estimate(rect,[0,0],Rig())
    mask = (conf>0)&(abs(xy-127.5).max(-1)>72)
    stats['outer_chart'] = [int(mask.sum()),float(np.median(abs(depth[mask]-2))*100)]
    (folder/'score.json').write_text(json.dumps(stats,indent=2))
    print(folder,stats.get('cpu_error'),np.round(contrast,1),stats['outer_chart'])


def gray(arr):
    return Image.fromarray(np.clip(arr,0,255).astype('uint8')).convert('RGB')


def compare_chart(root):
    """Use the same valid outer pixels in every arm to check selection bias."""
    depths = {}
    common = abs(xy-127.5).max(-1)>72
    for name in ('0','512','1024'):
        cfg,data,_ = load(root/name)
        images = rectify(data['eyes'],cfg)
        depth,conf,_ = estimate(images,data['gaze'],Rig())
        depths[name] = depth
        common &= conf>0
    if not common.any():
        raise ValueError("No jointly valid stereo matches")
    result = dict(common=int(common.sum()),median_error_cm={
        k:float(100*np.median(abs(d[common]-2))) for k,d in depths.items()})
    (root/'common.json').write_text(json.dumps(result,indent=2))
    print(result)


def line_chart(root, two_x):
    """Nearest-neighbour enlargement at identical physical chart coordinates."""
    from projection import camera_ray_to_retinal_pixel
    canvas = Image.new('RGB',(1112,700),'#091824')
    draw = ImageDraw.Draw(canvas)
    def text(x,y,value,size=18,color='#c2dfea'):
        draw.text((x,y),value,font=ImageFont.truetype('segoeui.ttf',size),fill=color)
    text(26,17,'Can the eye separate 20 stripes?',30,'white')
    text(26,66,'Same 30 cm span at 2 m    /    7.5 mm bars and gaps    /    left eye    /    nearest sensor sample')
    z,y = np.mgrid[0:82,0:758]
    rays = np.stack([0*y+199.8,-15.35+30*(y+.5)/758+3,-4-3*(z+.5)/82],-1)
    for i,path in enumerate([root/'0',two_x,root/'512',root/'1024',root/'2048']):
        cfg,data,_ = load(path)
        pix = camera_ray_to_retinal_pixel(rays,cfg).round().astype(int)
        eye = data['eyes'][0]
        strip = eye[pix[...,1],pix[...,0]]
        top = 120+110*i
        title = '256   uniform' if not i else f'{cfg.source}   /   {1/cfg.scale:g}× center'
        text(26,top+7,title,20,'white')
        count,_ = optical_metrics(data['eyes'],cfg)
        text(26,top+42,f'{count} of 20 rising edges')
        canvas.paste(gray(strip),(313,top))
    text(26,665,'Measured on the middle scan line at intensity 140 of 255. The count depends on chart phase and threshold.',16)
    canvas.save(root/'lines.png')


def board(root):
    cfg, data, _ = load(root/'1024')
    _,base,_ = load(root/'0')
    assert np.allclose(base['gaze'],data['gaze'])
    canvas = Image.new('RGB',(1144,978),'#091824')
    draw = ImageDraw.Draw(canvas)
    def label(x,y,string,size=17,color='#b5dbe8'):
        draw.text((x,y),string,font=ImageFont.truetype('segoeui.ttf',size),fill=color)
    label(24,12,'Colony    /    Binocular sampling',28,'white')
    label(606,25,f'85° field    •    6 cm baseline    •    gaze {data["gaze"].tolist()}°    •    seed 42')
    fov = sample(torch.tensor(base['eyes']),'fovea')[0].numpy()
    for i in range(2):
        raw = np.fromfile(root/'1024'/f'eye-{i}.bgra',np.uint8).reshape(1024,1024,4)
        photo = gray(.4*raw[...,0]+.6*raw[...,1])
        photo.save(root/f'source-{i}.png')
        for j,(img,title) in enumerate([(photo,'Source   /   1024'),(gray(base['eyes'][i]),'Uniform   /   256'),
                    (gray(fov[i]),'Foveated   /   12,040'),(gray(data['eyes'][i]),'Warped   /   4× center')]):
            x,y=24+j*280,61+i*302
            label(x,y,['L    ','R    '][i]+title)
            canvas.paste(img.resize((256,256),Image.Resampling.LANCZOS),(x,y+29))
    grid = gray(data['eyes'][0])
    d = ImageDraw.Draw(grid)
    for a in np.linspace(0,1,17):
        b = np.linspace(0,1,128)
        for path in [np.stack([b,b*0+a],1),np.stack([b*0+a,b],1)]:
            d.line(list(map(tuple,rectilinear_uv_to_retinal_uv(path,cfg)*255)),fill='#57c8da')
    t,r = slopes(cfg)
    density = 1/(t*r)
    q = np.clip((np.log2(density)+1.5)/5.5,0,1)
    heat = Image.fromarray(np.stack([255*q*q,225*q,65+160*(1-q)],-1).astype('uint8'))
    radius = int(round((rectilinear_uv_to_retinal_uv([.625,.5],cfg)[0]-.5)*256))
    crop = slice(128-radius,128+radius)
    for j,(img,title) in enumerate([(grid,'Grid   /   equal source intervals'),(heat,'Density   /   0.4× to 16×'),
            (gray(base['eyes'][0][96:160,96:160]),'Uniform   /   center crop'),(gray(data['eyes'][0][crop,crop]),'Warped   /   center crop')]):
        x=24+j*280
        label(x,667,title)
        canvas.paste(img.resize((256,256),Image.Resampling.NEAREST),(x,698))
    canvas.save(root/'comparison.png')


if __name__=='__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('root',type=Path)
    ap.add_argument('--board',action='store_true')
    ap.add_argument('--common',action='store_true')
    ap.add_argument('--lines',type=Path,help='folder for the 512 px, 2x capture')
    args = ap.parse_args()
    torch.set_num_threads(1)
    if args.lines:
        line_chart(args.root,args.lines)
    elif args.common:
        compare_chart(args.root)
    elif args.board:
        board(args.root)
    else:
        for file in args.root.glob('*/stats.json'):
            score(file.parent)
