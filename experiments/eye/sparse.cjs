'use strict'
// Experimental visual expansion, installed only in an isolated Node process.
// Each parent or founder owns its weights. Both eyes use the same wiring.
const cells=8192,fan=12,k=164,width=5120,outputs=12
function create(seed){
 let n=seed^0x5783a2ab
 const rand=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296}
 const links=new Int16Array(cells*fan),scores=new Float64Array(cells)
 for(let i=0;i<links.length;i++){
  let id
  do{id=1+Math.floor(rand()*width)}
  while(links.subarray(i-i%fan,i).some(v=>Math.abs(v)===id))
  links[i]=rand()<.5?id:-id
 }
 const w=Float64Array.from({length:cells*outputs},()=>.5*(rand()-.5))
 const gain=Float64Array.from({length:24},()=>1)
 const input=new Float64Array(2*width+1)
 function expand(field){
  const {grid,detail}=field
  let q=0
  for(let j=0;j<1024;j++){
   const v=grid[j],i=j*5+1
   input[width+i]=v;input[width-i]=-v
   for(let r=1;r<=4;r++){
    const x=v?4*detail[q++]:0
    input[width+i+r]=x;input[width-i-r]=-x
   }
  }
  // Maintain a min heap with deterministic ties. Silence earns no votes.
  const ids=new Uint16Array(k)
  const weaker=(i,j)=>scores[i]<scores[j]||scores[i]===scores[j]&&i>j
  let count=0
  for(let i=0,o=0;i<cells;i++){
   let v=0
   for(let j=0;j<fan;j++)v+=input[width+links[o++]]
   scores[i]=v
   if(v<=0)continue
   if(count<k){
    let h=count++
    while(h&&weaker(i,ids[(h-1)>>1])){ids[h]=ids[(h-1)>>1];h=(h-1)>>1}
    ids[h]=i
   }else if(weaker(ids[0],i)){
    let h=0
    while(2*h+1<count){
     let child=2*h+1
     if(child+1<count&&weaker(ids[child+1],ids[child]))child++
     if(!weaker(ids[child],i))break
     ids[h]=ids[child];h=child
    }
    ids[h]=i
   }
  }
  // Scale only strong inputs. Dim pixels retain their lower intensity.
  const wins=ids.subarray(0,count),values=Float64Array.from(wins,i=>scores[i])
  const norm=Math.max(1,Math.hypot(...values))
  const out=new Float64Array(outputs)
  for(let j=0;j<count;j++){
   const offset=wins[j]*outputs,x=values[j]/=norm
   for(let i=0;i<outputs;i++)out[i]+=x*w[offset+i]
  }
  return {wins,values,out}
 }
 return {expand,links,w,gain}
}
function install(mode){
 const U=require('../../unified'),E=require('../../retina')
 const states=new WeakMap(),{encode,train}=E,reset=U.reset
 const stats={eyes:0,active:0,dark:0,partial:0,updates:0,change:0}
 U.reset=m=>{
  reset(m)
  states.set(m.unified.visual,create(m.seed))
 }
 E.encode=(w,eyes,prepared,spatial)=>{
  const z=encode(w,eyes,prepared,spatial),state=states.get(w)
  if(!state)throw Error('Missing private visual state')
  for(let side=0;side<2;side++){
   const f=z.fields[side],a=f.sparse=state.expand(f)
   stats.eyes++;stats.active+=a.wins.length
   if(!a.wins.length)stats.dark++
   else if(a.wins.length<k)stats.partial++
   a.direct=new Float64Array(outputs)
   for(let i=0;i<outputs;i++){
    const j=2*i+side
    a.direct[i]=mode==='both'?Math.atanh(Math.max(-1+1e-15,Math.min(1-1e-15,z.images[j]))):0
    z.images[j]=Math.tanh(a.direct[i]*state.gain[i]+a.out[i]*state.gain[i+12])
   }
  }
  return z
 }
 E.train=(w,fields,images,gradient,spatial)=>{
  const state=states.get(w),g=state.gain,change=new Float64Array(24),direct=Array(24)
  const limit=x=>Math.min(2,Math.max(-2,x))
  for(let side=0;side<2;side++){
   const a=fields[side].sparse
   for(let i=0;i<outputs;i++){
    const j=2*i+side,d=.012*gradient[j]*(1-images[j]**2)
    direct[j]=gradient[j]*g[i]
    change[i]+=d*a.direct[i];change[i+12]+=d*a.out[i]
    for(let b=0;b<a.wins.length;b++){
     const at=a.wins[b]*outputs+i,v=d*g[i+12]*a.values[b]
     state.w[at]=limit(state.w[at]+v)
     stats.change+=Math.abs(v)
    }
   }
  }
  if(mode==='both')train(w,fields,images,direct,spatial)
  for(let i=0;i<24;i++)g[i]=limit(g[i]+change[i])
  stats.updates++
 }
 return {stats,states,restore(){E.encode=encode;E.train=train;U.reset=reset}}
}
module.exports={create,install,cells,fan,k,width,outputs}
