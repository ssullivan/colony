'use strict'

// stereo-g4-256-v1 and stereo-g8-256-v1. The software cameras run in the worker, inspector and
// headless lab. No scene handles, depth or material channels enter the encoder.
const Retina=(()=>{
 const browser=typeof module==='undefined'
 const habitat=browser?Habitat:require('./habitat')
 const sea=browser?Sea:require('./sea')
 const W=browser?TankWidth:require('./tank-width')
 const looks=browser?FoodLooks:require('./food-looks')
 const wrap=(v,size)=>v-size*Math.round(v/size)
 const families=[[.5,1,.8],[.56,.88,1],[1,.76,.42],[1,.54,.63],[.84,.76,1],[.69,1,.48]]
 const hunters=[[1,.32,.19],[1,.54,.18],[1,.26,.48],[.27,.9,1]]
 const particles=[[.78,1,.54],[1,.76,.28],[1,.49,.78]]
 // Shared with the WebGL renderer. No chemical payoff, taste or identity code.
 function fishColor(c,predation){
  if(c.silver)return [.52,.87,.95]
  if(predation&&c.hunter)return hunters[c.arms.style]
  const tone=predation&&c.arms?1-.3*c.arms.pattern:1
  return families[(c.family??0)%families.length].map(x=>x*tone)
 }
 function foodColor(f){
  if(f.look!=null)return looks.list[f.look].rgb
  return f.pod?.mysid?[1,.54,.33]:f.pod?[.38,.91,1]:f.orchard!=null?[1,.81,.35]:
   f.bud!=null?[.27,1,.7]:f.mineral?[1,.46,.22]:particles[f.kind]||[.7,.7,.7]
 }
 function shellColor(placed,stone){
  if(stone)return placed?[.58,.94,.84]:[.5,.73,.89]
  return placed?[.67,1,.84]:[1,.76,.43]
 }
 const N=256,F=128/Math.sqrt(3),near=.4,axis=Math.PI/6
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const mix=(a,b,x,y)=>[a[0]*x+b[0]*y,a[1]*x+b[1]*y,a[2]*x+b[2]*y]
 const gray=rgb=>.3*rgb[0]+.59*rgb[1]+.11*rgb[2]
 const X=[1,0,0],Y=[0,1,0],Z=[0,0,1]
 // Scratch space is reused synchronously. Only the packed exposure escapes.
 let depth=new Float32Array(N*N),light=new Float32Array(N*N)
 const visualCortex=browser?VisualCortex:require('./visual-cortex')
 const spectral=browser?Spectral:require('./spectral')
 // A surface records its spectrum only when it wins the shared depth test.
 // Reflectance ratios undo the luminance factor used by the mono raster.
 let tint=0,palette,material
 function shade(rgb){
  const l=gray(rgb)
  if(palette)tint=palette.push(rgb.map(x=>x/Math.max(.00001,l)))-1
  return l
 }
 let integral=new Float32Array(257*257),low=new Int16Array(N),high=new Int16Array(N)
 const radial=Float32Array.from({length:N*N},(_,i)=>
  1/Math.sqrt(1+(((i&255)-127.5)**2+((i>>8)-127.5)**2)/(F*F)))
 const screen=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
 const limit=Float32Array.from({length:N*4},(_,i)=>
  .5+.44*((screen[(i>>8)*4+(i&3)]+.5)/16-.5))
 // Clip at the near plane, then rasterize perspective-correct inverse depth.
 function clip(a,b){
  const t=(near-a[2])/(b[2]-a[2])
  return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),near]
 }
 function triangle(a,b,c,l){
  if(a[2]<near||b[2]<near||c[2]<near){
   if(a[2]<near&&b[2]<near&&c[2]<near)return
   const poly=[]
   for(const [u,v] of [[a,b],[b,c],[c,a]]){
    if(u[2]>=near)poly.push(u)
    if((u[2]>=near)!==(v[2]>=near))poly.push(clip(u,v))
   }
   for(let i=2;i<poly.length;i++)triangle(poly[0],poly[i-1],poly[i],l)
   return
  }
  const az=1/a[2],bz=1/b[2],cz=1/c[2]
  const ax=127.5+F*a[0]*az,bx=127.5+F*b[0]*bz,cx=127.5+F*c[0]*cz
  const ay=127.5+F*a[1]*az,by=127.5+F*b[1]*bz,cy=127.5+F*c[1]*cz
  const start=Math.max(0,Math.ceil(Math.min(ay,by,cy))),end=Math.min(255,Math.floor(Math.max(ay,by,cy)))
  if(start>end||Math.max(ax,bx,cx)<0||Math.min(ax,bx,cx)>255)return
  const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
  if(Math.abs(det)<1e-8)return
  const dx=((bz-az)*(cy-ay)-(cz-az)*(by-ay))/det,dy=((cz-az)*(bx-ax)-(bz-az)*(cx-ax))/det
  for(let y=start;y<=end;y++){
   let min=256,max=-1
   if((y<ay)!==(y<by))min=max=ax+(bx-ax)*(y-ay)/(by-ay)
   if((y<by)!==(y<cy)){
    const x=bx+(cx-bx)*(y-by)/(cy-by)
    min=Math.min(x,min);max=Math.max(x,max)
   }
   if((y<cy)!==(y<ay)){
    const x=cx+(ax-cx)*(y-cy)/(ay-cy)
    min=Math.min(x,min);max=Math.max(x,max)
   }
   const left=Math.max(0,Math.ceil(min)),right=Math.min(255,Math.floor(max))
   if(right<left)continue
   low[y]=Math.min(low[y],left);high[y]=Math.max(high[y],right)
   let z=az+dx*(left-ax)+dy*(y-ay)
   for(let i=y*256+left,j=y*256+right;i<=j;i++,z+=dx)if(z>depth[i]){
    depth[i]=z;light[i]=l
    if(palette)material[i]=tint
   }
  }
 }
 // A summed-area image gives a box approximation to a circle of confusion.
 // Quantize after blur on a fixed linear scale shared by both eyes.
 // The optional spectral experiment still thresholds each separate band.
 const fine=spectral.grayBits===8,maximum=fine?255:15,grayBytes=fine?65536:32768
 const patches=new Uint16Array(1024)
 function expose(focus,range,filter,last=true){
  const energy=filter?filter.light:light
  const inverse=filter?filter.depth:depth
  const bits=new Uint8Array(filter?8192:grayBytes)
  if(!filter)patches.fill(0)
  let x0=N,x1=-1,y0=N,y1=-1
  for(let y=0;y<N;y++)if(high[y]>=0){
   x0=Math.min(x0,low[y]);x1=Math.max(x1,high[y]);y0=Math.min(y0,y);y1=y
  }
  if(x1<0)return bits
  integral.fill(0,y0*257+x0,y0*257+x1+2)
  const far=1/range,power=1/focus
  for(let y=y0;y<=y1;y++){
   let sum=0,j=(y+1)*257+x0
   integral[j]=0
   for(let i=y*256+x0,end=y*256+x1;i<=end;i++){
    const z=depth[i]*radial[i]
    inverse[i]=z
    if(z<=far)energy[i]=0
    else{
     const gain=filter?filter.sensitivity[material[i]]*filter.transmission[Math.min(512,Math.round(1/z))]:1
     sum+=energy[i]=gain*light[i]*Math.min(1,2.5*(1-far/z))
    }
    j++;integral[j]=sum+integral[j-257]
   }
  }
  for(let y=y0;y<=y1;y++){
   const start=low[y],end=high[y]
   for(let x=start,i=y*256+x;x<=end;x++,i++){
    if(!energy[i])continue
    const r=Math.min(13,Math.round(124*Math.abs(inverse[i]-power)))
    let v=energy[i]
    if(r){
     const a=Math.max(x0,x-r),b=Math.min(x1,x+r)+1
     const h=Math.max(y0,y-r)*257,k=(Math.min(y1,y+r)+1)*257
     v=(integral[k+b]-integral[k+a]-integral[h+b]+integral[h+a])/((2*r+1)**2)
    }
    if(filter){
     if(v>=limit[i&1023])bits[i>>3]|=128>>(i&7)
    }else{
     const q=Math.min(maximum,Math.max(0,Math.floor(maximum*v+.5)))
     if(fine)bits[i]=q
     else bits[i>>1]|=q<<((1-(i&1))*4)
     patches[(y>>3)*32+(x>>3)]+=q
    }
   }
   if(last&&end>=start){
    depth.fill(0,y*256+start,y*256+end+1)
    light.fill(0,y*256+start,y*256+end+1)
   }
  }
  return bits
 }
 // One scratch arena per simulation. Only packed bytes leave it. During
 // commissioning, compare both backends on the very same rasterized eyes.
 let fast,trial
 function install(module,verify=true){
  const wasm=new WebAssembly.Instance(module).exports
  const base=65536,rad=base+525328,tiles=rad+262144,sums=tiles+2048,dst=sums+257*257*4
  wasm.memory.grow(Math.ceil((dst+grayBytes-wasm.memory.buffer.byteLength)/65536))
  const mem=wasm.memory.buffer
  new Float32Array(mem,rad,65536).set(radial)
  const totals=new Uint16Array(mem,tiles,1024)
  const scratch=[new Float32Array(mem,base,65536),new Float32Array(mem,base+262144,65536),
   new Int16Array(mem,base+524288,256),new Int16Array(mem,base+524800,256)]
  fast=(focus,range,output=patches)=>{
   wasm.expose(base,base+262144,base+524288,base+524800,focus,range,rad,tiles,sums,dst,+fine)
   output.set(totals)
   return new Uint8Array(mem,dst,grayBytes).slice()
  }
  trial=verify?{scratch,totals:new Uint16Array(1024),n:0,js:0,wasm:0}:null
  if(!trial)[depth,light,low,high]=scratch
 }
 function mono(focus,range){
  if(!fast)return expose(focus,range)
  if(!trial)return fast(focus,range)
  const t=trial
  t.scratch[0].set(depth);t.scratch[1].set(light)
  t.scratch[2].set(low);t.scratch[3].set(high)
  const start=performance.now(),reference=expose(focus,range),mid=performance.now()
  const result=fast(focus,range,t.totals),end=performance.now()
  if(result.some((v,i)=>v!==reference[i])||patches.some((v,i)=>v!==t.totals[i])){
   trial=fast=null
   return reference
  }
  if(++t.n>16){t.js+=mid-start;t.wasm+=end-mid}
  if(t.n===64){
   if(t.wasm<t.js)[depth,light,low,high]=t.scratch
   else fast=null
   trial=null
  }
  return reference
 }
 if(browser&&!spectral.enabled&&typeof WebAssembly!=='undefined'&&typeof location!=='undefined'&&
    /^https?:$/.test(location.protocol)&&new URLSearchParams(location.search).get('optics')!=='js'){
  fetch('optics.wasm?v=123').then(r=>r.arrayBuffer()).then(bytes=>WebAssembly.compile(bytes))
   .then(module=>install(module)).catch(()=>{}) // offline and restricted contexts keep JS
 }
 const ring=Array.from({length:10},(_,i)=>[Math.cos(i*Math.PI/5),Math.sin(i*Math.PI/5)])
 function frame(c){
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch||0),sp=Math.sin(c.pitch||0)
  const cr=Math.cos(c.roll||0),sr=Math.sin(c.roll||0)
  const front=[u*cp,v*cp,sp],right=[-v,u,0],down=[-u*sp,-v*sp,cp]
  return [front,mix(right,down,cr,sr),mix(down,right,cr,-sr)]
 }
 let tempLight,tempDepth
 function camera(p,c,axes,side,range,focus,cones){
  if(cones&&!material){
   material=new Uint16Array(N*N)
   tempLight=new Float32Array(N*N);tempDepth=new Float32Array(N*N)
  }
  palette=cones?[[1,1,1]]:null
  tint=0
  low.fill(N);high.fill(-1)
  const [front,right,down]=axes,size=.8+.2*Math.min(1,c.age/180)
  const shift=mix(front,right,4*size,side*3*size)
  const eye={x:c.x+shift[0],y:c.y+shift[1],z:c.z+shift[2]}
  const look=mix(front,right,Math.cos(axis),side*Math.sin(axis))
  const horizontal=mix(right,front,Math.cos(axis),-side*Math.sin(axis))
  const transform=t=>[dot(t,horizontal),dot(t,down),dot(t,look)]
  const open=p.ledges?.ocean,contrast=c.hydro?.skin?.contrast??.65
  const gain=Math.min(1.35,1.45*Math.sqrt(contrast))
  function point(x,y,z){
   return transform([open?x-eye.x:wrap(x-eye.x,W),open?y-eye.y:wrap(y-eye.y,720),z-eye.z])
  }
  function visible(o,r){
   return o[2]>-r&&Math.abs(o[0])<o[2]*1.733+2*r&&Math.abs(o[1])<o[2]*1.733+2*r&&dot(o,o)<(range+r)**2
  }
  function quad(a,b,c,d,l){
   triangle(a,b,c,l);triangle(a,c,d,l)
  }
  // A stack of elliptical cross sections. All shapes share the same z buffer.
  function solid(o,axes,a,b,h,l,detail=false){
   const [u,v,w]=axes
   let prev
   const steps=detail?6:4
   for(let i=0;i<=steps;i++){
    const angle=Math.PI*i/steps,k=Math.sin(angle)
    const center=mix(o,u,1,a*Math.cos(angle))
    const loop=ring.map(([x,y])=>mix(center,mix(v,w,x*b,y*h),1,k))
    if(prev)for(let j=0;j<10;j++){
     const f=(j+1)%10
     quad(prev[j],prev[f],loop[f],loop[j],l*(.85-.18*ring[j][1]))
    }
    prev=loop
   }
  }
  const world=[transform(X),transform(Y),transform(Z)]
  // At the two limits of the column, intersect the image rays with the
  // actual water surface and sand. Inverse axial depth varies linearly.
  function boundary(z,brightness){
   const distance=z-eye.z
   if(Math.abs(distance)>=range||Math.abs(distance)<near||brightness<.28)return
   const dx=horizontal[2]/(F*distance),dy=down[2]/(F*distance),cut=1/range
   for(let y=0;y<256;y++){
    const first=look[2]/distance-127.5*dx+(y-127.5)*dy
    if(Math.max(first,first+255*dx)<=cut)continue
    let l=256,h=-1
    for(let x=0,i=y*256;x<256;x++,i++){
     const v=first+x*dx
     if(v*radial[i]<=cut||v>1/near)continue
     if(x<l)l=x
     h=x
     depth[i]=v;light[i]=brightness
     if(palette)material[i]=tint
    }
    low[y]=Math.min(low[y],l);high[y]=Math.max(high[y],h)
   }
  }
  if(p.column){
   if(palette)shade([.68,.9,1])
   boundary(0,gain*(.42+.42*(p.weather?.light??.5)))
   if(palette)shade([.81,.72,.59])
   boundary(180,.42*gain)
  }
  tint=0
  function terrain(x,y,z,a,b,h){
   const o=point(x,y,z)
   if(visible(o,Math.max(a,b,h)))solid(o,world,a,b,h,.51*gain)
  }
  for(const [x,y,z,a,b,h] of p.ledges?.relief?.forms||[]){
   if(Math.abs(c.z-z)<range+h+6)terrain(x,y,z,a,b,h)
  }
  for(const wall of p.ledges?.walls||[])for(const [x,X,y,Y,z,Z] of wall.boxes){
   if(eye.x+range<x||eye.x-range>X||eye.y+range<y||eye.y-range>Y||eye.z+range<z||eye.z-range>Z)continue
   const a=point(x,y,z),b=point(X,y,z),d=point(x,Y,z),e=point(X,Y,z)
   const f=point(x,y,Z),g=point(X,y,Z),h=point(x,Y,Z),i=point(X,Y,Z)
   quad(a,b,e,d,.6*gain);quad(f,g,i,h,.38*gain)
   quad(a,d,h,f,.5*gain);quad(b,e,i,g,.5*gain);quad(a,b,g,f,.46*gain);quad(d,e,i,h,.46*gain)
  }
  if(eye.z+range>120)for(const [x,y,r] of habitat.rocks)terrain(x,y,156,r,r,36)
  if(palette)shade([.32,.85,.42])
  for(const b of p.forest?.beds||[]){
   const o=point(b.x,b.y,eye.z)
   if(!visible(o,b.radius+range)||eye.z+range<b.top)continue
   const base=b.bank?180-b.bank.h:180,span=(base-b.top)*(.55+.45*b.mass)
   for(let i=0;i<16;i++){
    const a=i*2.4,r=b.radius*Math.sqrt(i/16),x=b.x+r*Math.sin(a),y=b.y+r*Math.cos(a)
    const h=span*(1-.38*i/16)
    if(!visible(point(x,y,base-.5*h),.5*h+4))continue
    const root=point(x,y,base),tip=point(x+4*Math.sin(a),y+3*Math.cos(a),base-h)
    const m=mix(root,tip,.4,.6),u=mix(world[0],world[1],3*Math.sin(a),3*Math.cos(a))
    quad(root,mix(m,u,1,1),tip,mix(m,u,1,-1),.68*gain)
   }
  }
  function draw(list){
   if(!list)return
   for(const t of list){
    if(t===c||t.held!=null)continue
    const dx=open?t.x-eye.x:wrap(t.x-eye.x,W),dy=open?t.y-eye.y:wrap(t.y-eye.y,720),dz=t.z-eye.z
    if(dx*dx+dy*dy+dz*dz>(range+16)**2)continue
    const o=transform([dx,dy,dz])
    if(!visible(o,16))continue
    const d=Math.sqrt(dot(o,o)),transmission=p.sea?sea.clarity(p,eye,dx,dy,dz,d):1
    const g=gain*transmission
    const [u,v,w]=frame({a:t.a??t.pod?.heading??0,pitch:t.pitch,roll:t.roll}).map(transform)
    if(t.arms||t.silver){
     const k=t.silver? .75*(.68+.32*Math.min(1,(t.age??180)/180)):
      (.59+.41*Math.min(1,(t.age??360)/360))*(.69+.39*(t.arms.power??.5))
     const l=g*shade(fishColor(t,p.predation))+(t.morph100?.flash||0)
     const at=(x,y,z)=>mix(mix(o,u,1,x*k),mix(v,w,y*k,z*k),1,1)
     solid(o,[u,v,w],8*k,2.7*k,3.5*k,l,true)
     quad(at(-6,0,0),at(-12,0,-4),at(-10,0,0),at(-12,0,4),l)
     triangle(at(3,0,-2),at(-4,0,-5),at(-3,0,-2),l)
     for(const s of [-1,1])triangle(at(3,s*2,0),at(-3,s*5,2),at(-3,s*2,0),l)
     if(t.patient?.glow){
      if(palette)shade([.34,.95,1])
      solid(at(8,0,-4),world,1.4,1.4,1.4,1.5)
     }
    }else if('held' in t){
     const k=t.size??1,l=g*shade(shellColor(t.bed!=null||t.author!=null,t.stone))
     solid(o,[u,v,w],3.25*k,2.8*k,1.15*k,l)
     if(!t.stone)for(let i=-3;i<=3;i++){
      const tip=mix(o,u,1,-2*k),rim=mix(mix(o,u,1,2.5*k),v,1,i*.85*k)
      triangle(tip,mix(rim,w,1,-1.4*k),mix(rim,w,1,-.6*k),l*.6)
     }
    }else if(t.look!=null){
     const k=looks.list[t.look],l=g*shade(k.rgb)
     const at=k.points.map(([x,y,z])=>mix(mix(o,u,1,x*t.scale),mix(v,w,y*t.scale,z*t.scale),1,1))
     for(const [i,j,q,tone] of k.faces)triangle(at[i],at[j],at[q],l*tone)
    }else{
     const l=g*shade(foodColor(t)),a=t.pod?.mysid?6.5:t.pod||t.kind===1?4.5:2.8
     solid(o,[u,v,w],a,2,a>3?1.9:2.65,l)
     if(t.pod)for(const s of [-1,1]){
      triangle(o,mix(o,u,1,a),mix(mix(o,u,1,1.6*a),v,1,3*s),l)
     }
    }
   }
  }
  draw(p.food);draw(p.cells);draw(p.web?.shoal?.fish);draw(p.nests?.objects)
  const edge=p.ledges?.fringe
  if(edge){draw(edge.food);draw(edge.fish);draw(edge.prey);draw(edge.shells)}
  if(!cones)return mono(focus,range)
  const packed=new Uint8Array(8192*cones.length)
  for(let j=0;j<cones.length;j++){
   const f=spectral.filter(cones[j],palette,c.hydro?.skin?.light??.65,Math.max(0,eye.z))
   f.light=tempLight;f.depth=tempDepth
   packed.set(expose(focus,range,f,j===cones.length-1),j*8192)
  }
  palette=null
  return packed
 }
 function scan(p,c,range,prepared){
  const axes=frame(c),focus=c.plasticMind.unified.focus.slice()
  const cones=c.plasticMind.genes.cones
  function read(i){
   const bytes=camera(p,c,axes,i?1:-1,range,focus[i],cones?.[i])
   // Consume the scratch totals before the second eye reuses them.
   if(prepared&&!cones)prepared.push(normalize(patches,maximum))
   return bytes
  }
  const pair={left:read(0),right:read(1),focus}
  if(cones)pair.cones=cones
  return pair
 }
 // Integrate brightness over 8×8 receptive fields. Square-root compression
 // preserves small glints without letting a large wall saturate every unit.
 const count=Uint8Array.from({length:256},(_,i)=>i.toString(2).split('1').length-1)
 // Pending fields retain their dense save format. Rebuild the index once
 // after structured clone or restore, never share it between fish.
 const active=new WeakMap()
 function indices(grid){
  let list=active.get(grid)
  if(!list){
   list=[]
   for(let i=0;i<grid.length;i++)if(grid[i])list.push(i)
   active.set(grid,list)
  }
  return list
 }
 function normalize(sums,maximum){
  const grid=Array(1024).fill(0),list=[]
  let total=0
  for(let i=0;i<1024;i++)if(sums[i]){
   grid[i]=sums[i]/maximum;list.push(i);total+=sums[i]
  }
  const norm=Math.sqrt(256+(total/maximum)*.16)
  for(const i of list)grid[i]=Math.sqrt(grid[i])/norm
  active.set(grid,list)
  return grid
 }
 // Reconstruct patch sums from packed pixels for exports and the viewer.
 // A four-band color eye is also 32768 bytes. Always use the frame's
 // explicit cone metadata to distinguish it from a grayscale eye.
 function graySums(bytes){
  if(bytes.length!==grayBytes)throw Error('Wrong byte length for the selected eye format')
  const sums=new Uint16Array(1024)
  if(fine){
   for(let i=0;i<65536;i++)sums[(i>>11)*32+((i>>3)&31)]+=bytes[i]
   return sums
  }
  for(let i=0;i<grayBytes;i++)sums[(i>>10)*32+((i>>2)&31)]+=(bytes[i]>>4)+(bytes[i]&15)
  return sums
 }
 function band(bytes){
  const sums=new Uint16Array(1024)
  for(let i=0;i<8192;i++)sums[(i>>8)*32+(i&31)]+=count[bytes[i]]
  return normalize(sums,1)
 }
 // Tied left/right weights. Interleave to preserve both eyes even on the
 // six-channel path to the recurrent and predictive systems.
 // Four zero-mean convolutions with stride 8. Only nonempty patches
 // need a response. Their order is recoverable from the brightness grid
 // after a save, so the learning tape needs no copies of raw images.
 function texture(bytes,grid,kernels){
  const list=indices(grid),detail=new Float32Array(list.length*4)
  for(let k=0;k<list.length;k++){
   const j=list[k],start=(j>>5)*1024+(j&31)*4
   let a=0,b=0,c=0,d=0,total=0
   for(let row=0;row<8;row++)for(let col=0;col<4;col++){
    const p=start+row*128+col
    const l=fine?bytes[2*p]:bytes[p]>>4,r=fine?bytes[2*p+1]:bytes[p]&15
    if(!(l|r))continue
    const i=row*8+col*2
    total+=l+r
    a+=l*kernels[i]+r*kernels[i+1]
    b+=l*kernels[i+64]+r*kernels[i+65]
    c+=l*kernels[i+128]+r*kernels[i+129]
    d+=l*kernels[i+192]+r*kernels[i+193]
   }
   const scale=grid[j]/total
   detail[4*k]=a*scale;detail[4*k+1]=b*scale
   detail[4*k+2]=c*scale;detail[4*k+3]=d*scale
  }
  return {grid,detail}
 }
 function encode(w,eyes,prepared,spatial){
  // Cycle the same twelve spatial projections over independently evolved
  // planes. The network sees a fixed feature width and no pigment labels.
  const fields=prepared?.length===2?prepared:[eyes.left,eyes.right].map((bytes,i)=>{
   if(!eyes.cones)return normalize(graySums(bytes),maximum)
   const n=eyes.cones[i].length
   return n===1?band(bytes):Array.from({length:n},(_,j)=>band(bytes.subarray(j*8192,(j+1)*8192)))
  })
  if(spatial){
   fields[0]=texture(eyes.left,fields[0],spatial.kernels)
   fields[1]=texture(eyes.right,fields[1],spatial.kernels)
  }
  const images=[],net=spatial?.cortex
  const bypass=net&&(net.mode==='hybrid'||net.mode==='sparse')
  const direct=net?[new Float64Array(12),new Float64Array(12)]:null
  if(!net||bypass)for(let i=0;i<12;i++)for(const bank of fields){
   if(spatial){
    const {grid,detail}=bank,list=indices(grid),mix=spatial.blend,o=4*i
    let v=0
    for(let k=0;k<list.length;k++){
     const j=list[k],s=k*4
     const x=grid[j]+mix[o]*detail[s]+mix[o+1]*detail[s+1]+mix[o+2]*detail[s+2]+mix[o+3]*detail[s+3]
     v+=x*w[i*1024+j]
    }
    if(net)direct[bank===fields[0]?0:1][i]=v
    else images.push(Math.tanh(v))
    continue
   }
   const field=bank.length===1024?bank:bank[i%bank.length]
   let v=0
   const list=indices(field),offset=i*1024
   for(let k=0;k<list.length;k++){const j=list[k];v+=field[j]*w[offset+j]}
   images.push(Math.tanh(v))
  }
  if(net){
   const sums=fields.map((field,i)=>visualCortex.forward(net,field,direct[i]))
   for(let i=0;i<net.width;i++)images.push(Math.tanh(sums[0][i]),Math.tanh(sums[1][i]))
  }
  return {fields,images}
 }
 // Apply both eyes' gradients to the same pre-update weights.
 function trainSpatial(w,fields,images,grad,blend){
  const step=new Float64Array(1024)
  const lists=fields.map(f=>indices(f.grid))
  for(let i=0;i<12;i++){
   const o=4*i,offset=i*1024
   let a=0,b=0,c=0,d=0
   for(let side=0;side<2;side++){
    const n=2*i+side,g=.012*grad[n]*(1-images[n]**2)
    if(!g)continue
    const {grid,detail}=fields[side],list=lists[side]
    for(let k=0;k<list.length;k++){
     const j=list[k],s=k*4,delta=g*w[offset+j]
     step[j]+=g*(grid[j]+blend[o]*detail[s]+blend[o+1]*detail[s+1]+blend[o+2]*detail[s+2]+blend[o+3]*detail[s+3])
     a+=delta*detail[s];b+=delta*detail[s+1];c+=delta*detail[s+2];d+=delta*detail[s+3]
    }
   }
   for(const list of lists)for(let k=0;k<list.length;k++){
    const j=list[k]
    if(step[j]){w[offset+j]=Math.max(-2,Math.min(2,w[offset+j]+step[j]));step[j]=0}
   }
   const changes=[a,b,c,d]
   for(let k=0;k<4;k++)blend[o+k]=Math.max(-2,Math.min(2,blend[o+k]+changes[k]))
  }
 }
 function train(w,fields,images,grad,spatial,next,motor){
  if(spatial?.cortex){
   const net=spatial.cortex
   const direct=visualCortex.train(net,fields,images,grad,next,motor)
   if(net.mode==='hybrid'||net.mode==='sparse')trainSpatial(w,fields,images,direct,spatial.blend)
   return
  }
  if(spatial)return trainSpatial(w,fields,images,grad,spatial.blend)
  for(let i=0;i<24;i++){
   const d=.012*grad[i]*(1-images[i]**2)
   if(!d)continue
   const bank=fields[i&1],field=bank.length===1024?bank:bank[(i>>1)%bank.length]
   for(const j of indices(field)){
    const k=(i>>1)*1024+j
    w[k]=Math.min(2,Math.max(-2,w[k]+d*field[j]))
   }
  }
 }
 // Keep one committed frame per resident brain in the browser only.
 // An inspector's speculative decide() must never replace this exposure.
 const frames=new WeakMap()
 function remember(m,a,t){
  if(browser)frames.set(m,{...a.eyes,detail:a.eyes.cones?null:a.fields.map(b=>b.detail),
   gains:a.fields[0]?.vc?a.fields.map(b=>b.vc.gain):null,command:a.neural113.lens.target,t,
   action:{turn:a.turn,thrust:a.thrust,dive:a.dive,rest:a.rest,actuators:a.actuators,
    inputs:a.inputs,affect:a.affect}})
 }
 return {scan,encode,graySums,train,remember,install,backend:()=>trial?'Checking':fast?'Wasm':'JS',
  display:(m,f)=>frames.set(m,f),last:m=>frames.get(m),fishColor,foodColor,shellColor}
})()
if(typeof module!=='undefined')module.exports=Retina
