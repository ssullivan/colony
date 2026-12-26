'use strict'

// Optional trichromatic scene approximation. Receptor peaks are names for
// a continuous tuning axis in the model, not measured fish photopigments.
const Spectral=(()=>{
 const enabled=typeof module==='undefined'
  ?new URLSearchParams(location.search).get('cones')==='1'
  :process.env.COLONY_CONES==='1'
 const clip=(x,a,b)=>Math.max(a,Math.min(x,b))
 function inherit(seed,parent){
  let s=seed^0x49524953
  const rng=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  const perturb=()=>rng()-rng()
  const make=()=>({peak:420+240*rng(),width:24+50*rng(),gain:.55+rng()})
  const mutate=(v,d,a,b)=>clip(v+(rng()<.24?d*perturb():0),a,b)
  const develop=old=>{
   if(!old)return Array.from({length:1+Math.floor(4*rng())},make)
   const channels=old.map(c=>({peak:mutate(c.peak,36,420,660),
    width:mutate(c.width,14,18,90),gain:mutate(c.gain,.3,.25,1.8)}))
   const pick=Math.floor(rng()*channels.length)
   if(rng()<.1){
    if(channels.length===1||channels.length<4&&rng()<.5){
     const c=channels[pick]
     channels.push({...c,peak:clip(c.peak+84*perturb(),420,660)})
    }else channels.splice(pick,1)
   }
   return channels
  }
  return [develop(parent?.[0]),develop(parent?.[1])]
 }
 function fee(eyes){
  let cost=0
  for(const channels of eyes){
   cost+=.00045*(channels.length-1)
   for(const c of channels)cost+=.00012*c.gain**2
  }
  return cost
 }
 const weights=c=>{
  const w=[625,535,455].map(nm=>Math.exp(-.5*((nm-c.peak)/c.width)**2))
  const sum=w[0]+w[1]+w[2]
  return w.map(x=>x/sum)
 }
 function filter(c,colors,brightness,depth){
  const w=weights(c)
  const sensitivity=colors.map(rgb=>w[0]*rgb[0]+w[1]*rgb[1]+w[2]*rgb[2])
  // Three-anchor attenuation approximation. Long wavelengths decay faster.
  const absorption=.0015+.002*w[1]+.008*w[0]
  const adaptation=1+(c.gain-1)*(1-brightness)
  const transmission=new Float32Array(513)
  for(let i=0;i<=512;i++)transmission[i]=adaptation*Math.exp(-absorption*(depth+i))
  return {sensitivity,transmission}
 }
 const precision=typeof module==='undefined'?new URLSearchParams(location.search).get('gray'):process.env.COLONY_GRAY
 const grayBits=!enabled&&precision==='8'?8:4
 return {enabled,grayBits,inherit,fee,weights,filter}
})()
if(typeof module!=='undefined')module.exports=Spectral
