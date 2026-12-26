'use strict'
// A snout impulse on a shelf, in horizontal pond units per tick.
// The shelf normal supports weight until a piece crosses the lip.
const Nudge=(()=>{
 const cost=.08,edge=46
 const mass=o=>o.stone?1.8:1
 const speed=v=>Math.hypot(v.x,v.y)
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 function strike(o,heading,thrust){
  const v=(2.9+1.5*Math.min(1,Math.max(0,thrust)))/mass(o)
  o.slide={x:v*Math.cos(heading),y:v*Math.sin(heading)}
  o.settled=false
 }
 function impact(a,b){
  const d=gap(a,b)
  if(d>=6||d<1e-6)return false
  const x=(b.x-a.x)/d,y=(b.y-a.y)/d,u=a.slide,v=b.slide??{x:0,y:0}
  const approach=(u.x-v.x)*x+(u.y-v.y)*y
  if(approach<=0)return false
  const impulse=1.55*approach/(1/mass(a)+1/mass(b))
  u.x-=impulse*x/mass(a);u.y-=impulse*y/mass(a)
  v.x+=impulse*x/mass(b);v.y+=impulse*y/mass(b)
  b.slide=v;b.settled=false
  return true
 }
 function advance(s,t,radius){
  const movers=s.objects.filter(o=>o.slide)
  for(const o of movers){
   const v=o.slide
   o.x+=v.x;o.y+=v.y
   o.spin=(o.spin||0)+speed(v)*.13
  }
  for(const o of movers)for(const b of s.objects){
   if(o===b||b.roll||b.held!=null||b.bed!=null||(!b.slide&&!b.settled)||Math.abs(b.z-o.z)>1)continue
   if(impact(o,b))s.motion.impacts++
  }
  for(const o of movers){
   const v=o.slide
   const i=s.sites.findIndex(b=>Math.abs(b.z-o.z)<1&&gap(b,o)<=edge)
   if(i<0){
    // Normal sinking resumes in Nests.tick.
    delete o.slide;o.vz=0;s.motion.falls++
    continue
   }
   const b=s.sites[i]
   const drag=o.stone?.83:.91
   v.x*=drag;v.y*=drag
   const caught=!s.free&&gap(b,o)<=radius&&b.until<=t
   if(caught||speed(v)<.13){
    o.settled=true;delete o.slide
    if(caught){
     o.bed=i;b.loose=t+450;s.motion.arrived++
    }
   }
  }
 }
 // A contextual bandit. Only shape, bearing relative to the rim and
 // visible separation enter the two value estimates.
 const dot=(w,x)=>w.reduce((n,v,i)=>n+v*x[i],0)
 function hatch(id){
  return {w:[[.48,0,0,0],[.48,0,0,0]],bits:Math.imul(id^0x934fe2,0x615bc57)>>>0,
   lessons:0,missed:0,watch:null,carry:null,last:null}
 }
 function cue(angle,stone,d){
  return [1,Math.cos(angle),stone?1:-1,Math.min(1,d/40)]
 }
 function values(m,x){return m.w.map(row=>dot(row,x))}
 function probability(m,x){
  const [lift,push]=values(m,x)
  return 1/(1+Math.exp((lift-push)/.16))
 }
 function choose(m,x){
  m.bits=(Math.imul(m.bits,1664525)+1013904223)>>>0
  return m.bits/4294967296<probability(m,x)
 }
 function learn(m,x,push,delivered,spent,rate=.64){
  const w=m.w[+push],returnValue=Number(delivered)-spent
  const error=returnValue-dot(w,x)
  const scale=rate*error/dot(x,x)
  for(let i=0;i<w.length;i++)w[i]+=scale*x[i]
  m.lessons++
  m.last={push,delivered,spent,returnValue}
 }
 // Follow a local shape using relative motion. No world handle or
 // attachment label survives the strike. A close lookalike can fool it.
 function track(m,observations){
  const f=m.watch
  if(!f)return
  f.age++
  let found,d=f.age===1?5:3.5
  for(const o of observations){
   if(o.stone!==f.stone)continue
   const r=Math.hypot(o.x-f.x-f.vx,o.y-f.y-f.vy,o.z-f.z)
   if(r<d){found=o;d=r}
  }
  if(found){
   f.vx=found.x-f.x;f.vy=found.y-f.y
   Object.assign(f,{x:found.x,y:found.y,z:found.z})
   if(Math.hypot(f.vx,f.vy)<.08){
    learn(m,f.cue,true,found.inside,cost)
    m.watch=null
   }
  }else{f.x+=f.vx;f.y+=f.vy}
  if(m.watch&&(!found||f.age>=44)){m.watch=null;m.missed++}
 }
 return {cost,edge,mass,strike,impact,advance,hatch,cue,values,probability,choose,learn,track}
})()
if(typeof module!=='undefined')module.exports=Nudge
