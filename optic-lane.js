'use strict'
// A straight, still-water lane. Clamp the requested effort, then let
// the same motor readout, moving-water body and eyes as in the sea run.
const OpticLane=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const [P,S,B,K,L,H,O]=typeof module==='undefined'?
  [{pond,move},Sea,Body,Kelp,Ledges,Hydro,Optic]:
  ['pond','sea','body','kelp','ledges','hydro','optic'].map(k=>require('./'+k))
 const start=96,end=240,length=360
 const modes=['learn','freeze','dark','replay']
 function lane(seed){
  const p=P.pond(seed,true,'deep','column',true,true,null,8),w={basins:[p]}
  S.enable(p);B.enable(p);K.enable(p);L.enable(w)
  p.navigation={mode:'landmarks'}
  p.currents=false;p.memory=p.reinforce=true
  p.ledges.walls=[]
  p.forest.beds=Array.from({length:15},(_,i)=>({x:i*64,y:100+(i%2?28:-28),kind:i%3,top:20,radius:12,mass:1}))
  p.sea.oxygen.fill(1)
  H.enable(w,true);O.enable(w)
  return p
 }
 function run(pool,index,factor,mode,donor){
  const c=structuredClone(pool.cells[index])
  const p={...pool,cells:[c],hydro:{...pool.hydro},physiology:{...pool.physiology},
   sea:{...pool.sea,demand:pool.sea.demand.slice()}}
  Object.assign(c,{age:200,x:30+(c.id*31)%64,y:100,z:26,a:0,vz:0,air:1})
  c.diving[1]=.5;c.body.pressure=B.pressure(c.z);c.hydro.trim=c.z
  const eye=c.hydro.eye,frames=[],views=[]
  for(let t=0;t<length;t++){
   p.t=t
   p.frozen=mode==='freeze'&&t>=start
   let view=K.glimpse(p,c,114)
   if(t>=start&&mode==='dark')view=[]
   if(t>=start&&mode==='replay')view=donor[t]
   views.push(view)
   const a={view,turn:0,dive:0,thrust:.52,pitch:0}
   O.plan(p,c,a)
   // Only the plant receives the perturbation. The observer records
   // displacement after the motor and perception updates are complete.
   if(t>=start&&t<end)a.stride=factor
   const x=c.x,prior=eye.samples
   P.move(c,a,p);c.age++
   frames.push({travel:c.x-x+(c.x<x?lakeWidth:0),effort:a.thrust,response:eye.response,
    reference:eye.reference,sample:eye.samples>prior?eye.last.measured:null})
  }
  return {frames,views}
 }
 function test(pool,index,factor){
  const donor=run(pool,(index+1)%pool.cells.length,2-factor,'learn')
  return Object.fromEntries(modes.map(k=>[k,run(pool,index,factor,k,donor.views).frames]))
 }
 const mean=(rows,key,from,to)=>rows.slice(from,to).reduce((v,r)=>v+r[key],0)/(to-from)
 function score(rows){
  const base=mean(rows,'travel',start-36,start)
  const late=mean(rows,'travel',end-36,end)/base
  return {base,late,error:Math.abs(late-1),effort:mean(rows,'effort',end-36,end),
   after:mean(rows,'travel',end+4,end+12)/base,recovery:mean(rows,'travel',length-36,length)/base}
 }
 return {start,end,length,modes,lane,run,test,score}
})()
if(typeof module!=='undefined')module.exports=OpticLane
