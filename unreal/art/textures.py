"""Build seamless reef textures and a UV-matched parrotfish skin with NumPy."""
from pathlib import Path
import numpy as np
import struct
import zlib

rng = np.random.default_rng(451)
def save(name, a):
    def chunk(tag, data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data))
    rgb = np.clip(a,0,255).astype(np.uint8)
    h,w,_ = rgb.shape
    rows = b"".join(b"\0"+row.tobytes() for row in rgb)
    Path("Local/T_"+name+".png").write_bytes(b"\x89PNG\r\n\x1a\n"+
        chunk(b"IHDR",struct.pack(">2I5B",w,h,8,2,0,0,0))+
        chunk(b"IDAT",zlib.compress(rows,2))+chunk(b"IEND",b""))

def grid(h,w):
    y,x = np.indices((h,w),dtype=np.float32)
    return x/w,y/h

def fade(x):
    t=np.clip(x,0,1)
    return t*t*(3-2*t)

def blend(a,b,t):
    return a+(np.asarray(b,dtype=np.float32)-a)*t[:,:,None]

def band(x,r):
    return np.exp(-(x/r)**2)

x,y = grid(1024,2048)
skin=blend(np.array([11,44,93],np.float32),[6,219,211],fade(y*2.2))
skin=blend(skin,[212,236,141],fade((y-.55)*2.4))
# Stagger rows of crescent-shaped scale margins.
row = y*12 + .48*np.sin(x*5)
dy = row%1-.5
col = x*21 + .5*(np.floor(row)%2) - .36*dy**2*4
dx = col%1
body = fade((.68-x)*22)*fade((x-.01)*15)
skin=blend(skin,[130,39,95],body*(.76*band(dx-.08,.055)+.36*band(abs(dy)-.5,.055)))
skin+=body[:,:,None]*(band(dx-.24,.14)*band(dy+.19,.23))[:,:,None]*[54,38,54]
skin=blend(skin,[255,136,112],fade((x-.62)*7)*fade((.35+.18*(x-.8)-y)*28))
skin=blend(skin,[6,247,242],fade((x-.64)*18)*band(y-.39-.08*np.sin(13*x),.046))
skin=blend(skin,[252,138,97],fade((x-.74)*14)*band(y-.56+.028*np.sin(20*x),.017))
gill = x-.627-.24*(y-.5)**2-.13*(y-.5)
skin=blend(skin,[253,37,75],band(gill,.009)*fade((y-.41)*24)*fade((.82-y)*22))
skin=blend(skin,[255,232,25],band((x-.63)**2+((y-.425)*.48)**2,.00019))
skin=blend(skin,[255,174,16],band(x-.064,.022)*band(y-.49,.14))
skin+=rng.normal(0,3,x.shape)[:,:,None]
save("Fish",skin)

x,y=grid(2048,2048)
def noise(freq):
    samples=rng.standard_normal((freq,freq),dtype=np.float32)
    i,j=(x*freq).astype(int),(y*freq).astype(int)
    u,v=fade(x*freq-i),fade(y*freq-j)
    return ((samples[j,i]*(1-u)+samples[j,(i+1)%freq]*u)*(1-v)+
            (samples[(j+1)%freq,i]*(1-u)+samples[(j+1)%freq,(i+1)%freq]*u)*v)

grain=rng.standard_normal(x.shape,dtype=np.float32)
cloud=sum(noise(2**i)*(.83**i) for i in range(2,11))
wave=2*np.pi*(y*17+np.sin(x*2*np.pi)*.9+.24*noise(4)+.05*noise(12))
sand=141+grain*12+cloud*9+np.sin(wave)*11+np.sin(wave*2+.9)*7
sand-=fade((noise(350)-1.65)*3)*54
save("Sand",sand[:,:,None]*[1.15,1.04,.76])
rubble=noise(92)
stone=blend(np.array([35,40,59],np.float32),[169,149,131],fade(.5+cloud*.22))
stone=blend(stone,[76,116,56],fade((noise(7)+cloud*.29-.56)*2))
stone=blend(stone,[183,92,92],fade((noise(17)+rubble*.3-1.27)*3))
stone+=(grain*9+rubble*11+noise(260)*9-band(cloud,.08)*22)[:,:,None]
save("Rock",stone)
