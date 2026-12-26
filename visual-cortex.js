'use strict'

// Optional binocular encoder. All learning uses the fish's next observation.
// No world, object handles, coordinates or reward labels enter this module.
const VisualCortex=(()=>{
 const browser=typeof module==='undefined'
 const sparse=browser?VisualSparse:require('./visual-sparse')
 const query=browser?new URLSearchParams(location.search):null
 const get=(key,env)=>browser?query.get(key):process.env[env]
 const modes=['direct','conv','attention','hybrid','sparse']
 const choice=get('cortex','COLONY_CORTEX')
 const mode=(browser?Spectral:require('./spectral')).enabled?'direct':
  choice==='1'?'hybrid':modes.includes(choice)?choice:'direct'
 const size=Number(get('features','COLONY_FEATURES'))
 const width=mode!=='direct'&&[24,48].includes(size)?size:12
 const key=mode==='direct'?'':':vc1:'+mode+':'+width
 const caches=new WeakMap()
 const zeros=n=>new Float64Array(n)
 const clip=x=>Math.max(-2,Math.min(2,x))
 const fan=4,sites=64,volume=sites*fan
 // Extra genes are appended after the original genome. All conditions start
 // with identical direct, motor, recurrent, attention and reflex weights.
 function inherit(m,make,parent){
  if(mode==='direct')return
  const g=m.genes
  g.vcFirst=make('vcFirst',5*9*fan,.58)
  g.vcSecond=make('vcSecond',fan*9*fan,.65)
  g.vcSalience=make('vcSalience',fan,1.6)
  g.vcRead=make('vcRead',12*volume,.29)
  g.vcPath=make('vcPath',12,.5)
  // Draw the wider channels last so all widths share their first 12
  // readouts and direct gains, including the same mutation draws.
  if(width>12){
   g.vcWide=make('vcWide',(width-12)*volume,.29)
   g.vcExtra=make('vcExtra',32*(width-12)*2,.2)
  }
  g.vcMode=mode
  g.vcSeed=parent?.vcSeed??m.seed
 }
 function reset(m){
  const g=m.genes,u=m.unified
  if(!g.vcMode)return
  const read=g.vcRead.concat(g.vcWide||[]),n=read.length/volume
  const net=u.spatial.cortex={mode:g.vcMode,width:n,seed:g.vcSeed,steps:0,error:0,
   first:g.vcFirst.slice(),second:g.vcSecond.slice(),salience:g.vcSalience.slice(),
   read,path:g.vcPath.map(v=>1+v),predict:Array(16*(n+6)).fill(0)}
  if(g.vcMode==='sparse'){
   const expansion=sparse.create(net.seed,null,Float32Array)
   net.sparse=expansion.w
   caches.set(net,expansion)
  }
  // Wider views add input columns to the camera token. Keep the first 24
  // columns and bias exactly aligned across width experiments.
  if(n>12){
   const w=u.projections[0],stride=2*(n-12),out=[]
   for(let i=0;i<32;i++)out.push(...w.slice(25*i,25*i+24),...g.vcExtra.slice(i*stride,(i+1)*stride),w[i*25+24])
   u.projections[0]=out
  }
 }
 // Precompute the valid taps of 3x3 stride-two convolutions with zero padding.
 function stencil(side,depth){
  const links=[]
  for(let y=0;y<side;y+=2)for(let x=0;x<side;x+=2){
   const to=(y*side/4+x/2)*fan
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const a=x+j-1,b=y+i-1
    if(a>=0&&b>=0&&a<side&&b<side)links.push((b*side+a)*depth,(i*3+j)*depth*fan,to)
   }
  }
  return {links:Int32Array.from(links),depth,length:side*side}
 }
 const lower=stencil(32,5),upper=stencil(16,4)
 function convolve(x,w,{links,depth,length}){
  const y=zeros(length)
  for(let t=0;t<links.length;t+=3){
   const start=links[t],o=links[t+2]
   let r=links[t+1]
   for(let i=start;i<start+depth;i++,r+=4){
    const a=x[i]
    if(!a)continue
    y[o]+=a*w[r];y[o+1]+=a*w[r+1];y[o+2]+=a*w[r+2];y[o+3]+=a*w[r+3]
   }
  }
  for(let i=0;i<length;i++)if(y[i])y[i]=Math.tanh(y[i])
  return y
 }
 function unpack(field){
  const x=zeros(5120)
  let q=0
  for(let i=0;i<1024;i++)if(field.grid[i]){
   x[5*i]=field.grid[i]*12
   for(let k=1;k<=4;k++)x[5*i+k]=field.detail[q++]*48
  }
  return x
 }
 function forward(net,field,direct){
  const first=convolve(unpack(field),net.first,lower)
  const second=convolve(first,net.second,upper)
  const gain=zeros(sites),local=zeros(volume)
  let total=0
  for(let s=0;s<sites;s++){
   let logit=0
   if(net.mode!=='conv')for(let k=0;k<fan;k++)logit+=net.salience[k]*second[s*fan+k]
   total+=gain[s]=Math.exp(logit)
  }
  for(let s=0;s<sites;s++){
   gain[s]*=sites/total
   for(let k=0;k<fan;k++)local[s*fan+k]=gain[s]*second[s*fan+k]
  }
  let mb
  if(net.sparse){
   if(!caches.has(net))caches.set(net,sparse.create(net.seed,net.sparse))
   mb=caches.get(net).expand(field)
  }
  const sum=zeros(net.width),bypass=net.mode==='hybrid'||net.mode==='sparse'
  for(let i=0;i<net.width;i++){
   let v=0
   for(let k=0;k<volume;k++)v+=net.read[i*volume+k]*local[k]
   if(i<12&&bypass)v+=net.path[i]*direct[i]+(mb?mb.out[i]:0)
   sum[i]=v
  }
  field.vc={first,second,gain,local,sum,direct,mb}
  return sum
 }
 // The predictor targets a fixed, coarse image of the next exposure. It
 // cannot lower its error by teaching the encoder to emit a constant target.
 function target(field){
  const y=zeros(16)
  for(let i=0;i<1024;i++)y[(i>>8)*4+((i>>3)&3)]+=field.grid[i]
  for(let i=0;i<16;i++)y[i]=Math.tanh(y[i]*.65)
  return y
 }
 function gradients(net){
  return {first:zeros(net.first.length),second:zeros(net.second.length),read:zeros(net.read.length),
   salience:zeros(fan),path:zeros(12),predict:zeros(net.predict.length)}
 }
 function backward(x,y,w,d,grad,{links,depth},propagate){
  for(let i=0;i<d.length;i++)d[i]*=1-y[i]*y[i]
  const prev=propagate?zeros(x.length):null
  for(let t=0;t<links.length;t+=3){
   const start=links[t],o=links[t+2]
   let r=links[t+1]
   for(let i=start;i<start+depth;i++,r+=fan){
    if(propagate)prev[i]+=w[r]*d[o]+w[r+1]*d[o+1]+w[r+2]*d[o+2]+w[r+3]*d[o+3]
    if(!x[i])continue
    for(let j=0;j<fan;j++)grad[r+j]+=x[i]*d[o+j]
   }
  }
  return prev
 }
 function backprop(net,f,ds,g){
  const {first,second,gain,local,direct}=f.vc
  const dl=zeros(volume),dscore=zeros(sites)
  for(let i=0;i<net.width;i++){
   if(i<12&&(net.mode==='hybrid'||net.mode==='sparse'))g.path[i]+=ds[i]*direct[i]
   for(let j=0,o=i*volume;j<volume;j++){
    g.read[o+j]+=ds[i]*local[j]
    dl[j]+=ds[i]*net.read[o+j]
   }
  }
  let mean=0
  if(net.mode!=='conv')for(let s=0,i=0;s<sites;s++){
   for(let k=0;k<fan;k++,i++)dscore[s]+=dl[i]*local[i]
   mean+=dscore[s]/sites
  }
  for(let s=0,i=0;s<sites;s++){
   const v=dscore[s]-mean*gain[s]
   for(let k=0;k<fan;k++,i++){
    g.salience[k]+=v*second[i]
    dl[i]=dl[i]*gain[s]+v*net.salience[k]
   }
  }
  const dh=backward(first,second,net.second,dl,g.second,upper,true)
  backward(unpack(f),first,net.first,dh,g.first,lower,false)
 }
 function train(net,fields,images,grad,next,motor){
  const g=gradients(net),n=net.width,source=Array(24).fill(0)
  let error=0
  for(let side=0;side<2;side++){
   const x=Array.from({length:n},(_,i)=>images[2*i+side]).concat(motor,1)
   const y=target(next[side]),dz=zeros(n)
   for(let i=0;i<16;i++){
    let z=0
    const o=i*x.length
    for(let k=0;k<x.length;k++)z+=x[k]*net.predict[o+k]
    const diff=y[i]-z
    error+=Math.abs(diff)
    for(let k=0;k<x.length;k++){
     g.predict[o+k]+=diff*x[k]
     if(k<n)dz[k]+=diff*net.predict[o+k]/16
    }
   }
   const ds=zeros(n)
   for(let i=0;i<n;i++){
    const j=i*2+side,v=grad[j]+dz[i]
    ds[i]=v*(1-images[j]*images[j])
    if(i<12)source[j]=v*net.path[i]
   }
   backprop(net,fields[side],ds,g)
   const mb=fields[side].vc.mb
   if(mb)for(let b=0;b<mb.wins.length;b++)for(let i=0;i<12;i++){
    const k=mb.wins[b]*12+i
    net.sparse[k]=clip(net.sparse[k]+.012*ds[i]*mb.values[b])
   }
  }
  for(const name of Object.keys(g)){
   const w=net[name],d=g[name]
   const rate=name==='predict'?.08/(n+6):.012
   for(let i=0;i<w.length;i++)w[i]=clip(w[i]+rate*d[i])
  }
  net.steps++;net.error=error/32
  return source
 }
 return {mode,width,key,modes,inherit,reset,forward,train,gradients,backprop,target}
})()
if(typeof module!=='undefined')module.exports=VisualCortex
