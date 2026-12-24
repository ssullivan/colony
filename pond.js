'use strict'
const W=960,H=720,TAU=2*Math.PI
function pond(seed){
 let state=2166136261
 for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)
 const p={seed,state,t:0,supply:100,food:[],cells:[],births:0,history:[]}
 for(let i=0;i<100;i++)sprout(p)
 for(let i=0;i<54;i++){
  const traits=Array.from({length:3},()=>.08+.84*random(p))
  hatch(p,random(p)*W,random(p)*H,traits,i,0,52+random(p)*42)
 }
 record(p)
 p.start=p.history[0]
 return p
}
function random(p){
 p.state=(Math.imul(p.state,1664525)+1013904223)>>>0
 return p.state/4294967296
}
function sprout(p){
 if(p.food.length>=220)return
 const x=random(p)*W,y=random(p)*H
 p.food.push({x,y})
}
function hatch(p,x,y,g,family,gen,e){
 p.cells.push({x,y,g,family,gen,e,id:++p.births,age:0,a:random(p)*TAU})
}
function record(p){
 const mean=i=>p.cells.reduce((s,c)=>s+c.g[i],0)/(p.cells.length||1)
 p.history.push({t:p.t,n:p.cells.length,g:[0,1,2].map(mean)})
 if(p.history.length>151)p.history.shift()
}
function wrap(d,w){return d>w/2?d-w:d< -w/2?d+w:d}
function step(p){
 if(!p.cells.length)return
 p.t++
 const rate=.83*p.supply/100
 for(let j=Math.floor(rate+random(p));j>0;j--)sprout(p)
 for(let i=p.cells.length-1;i>=0;i--){
  const c=p.cells[i], [motor,sense,agility]=c.g
  const speed=1.25+motor*3,turn=.055+.38*agility
  let nearest=-1,best=(32+128*sense)**2,angle=c.a
  for(let k=0;k<p.food.length;k++){
   const f=p.food[k],dx=wrap(f.x-c.x,W),dy=wrap(f.y-c.y,H),d=dx*dx+dy*dy
   if(d<best){nearest=k;best=d;angle=Math.atan2(dy,dx)}
  }
  if(nearest>=0){
   c.a+=Math.max(-turn,Math.min(turn,wrap(angle-c.a,TAU)))
   if(best<100){
    p.food.splice(nearest,1)
    c.e+=23
   }
  }else c.a+=(random(p)-.5)*turn
  c.a=wrap(c.a,TAU)
  c.x=(c.x+speed*Math.cos(c.a)+W)%W
  c.y=(c.y+speed*Math.sin(c.a)+H)%H
  c.age++
  c.e-=.12+.25*motor**2+.18*sense**2+.1*agility**2
  if(c.e<=0||c.age>=1300){
   p.cells.splice(i,1)
  }else if(c.e>=118){
   c.e=(c.e-8)/2
   const genes=c.g.map(x=>Math.min(1,Math.max(0,x+.18*(random(p)-random(p)))))
   hatch(p,c.x,c.y,genes,c.family,c.gen+1,c.e)
   p.cells.at(-1).a=wrap(c.a+Math.PI,TAU)
  }
 }
 if(p.t%100===0||!p.cells.length)record(p)
}
if(typeof module!=='undefined')module.exports={pond,step}
