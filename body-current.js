'use strict'
// Two bodies with identical landmark histories. The examiner controls
// the flume. Neither the motor model nor its readout sees those controls.
const BodyCurrent=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const [L,H,O,K,B]=typeof module==='undefined'?[OpticLane,Hydro,Optic,Kelp,Body]:
  ['optic-lane','hydro','optic','kelp','body'].map(k=>require('./'+k))
 const change=96,leave=240,finish=leave+12,effort=.52
 const modes=['split','learn','swap','freeze'],causes=['fins','water']
 const speed=c=>1.25+3*c.g[0]
 function fish(original){
  const c=structuredClone(original)
  Object.assign(c,{age:200,x:30+(c.id*31)%64,y:100,z:26,a:0,vz:0,air:1})
  c.diving[1]=.5;c.body.pressure=B.pressure(c.z);c.hydro.trim=c.z
  return c
 }
 function pool(p){
  return {...p,hydro:{ticks:0,speed:0,slip:0},physiology:{...p.physiology},
   sea:{...p.sea,demand:p.sea.demand.slice()}}
 }
 function stroke(p,c,t,thrust,fin,flow){
  p.t=t
  const prior=c.x
  H.move(p,c,{dive:0,turn:0,thrust},speed(c)*thrust*fin,{x:flow,y:0,z:0})
  c.age++
  return c.x-prior+(c.x-prior< -lakeWidth/2?lakeWidth:0)
 }
 function transfer(p,c,m,fin,request){
  // As in a tidal crossing, clear the local drift and the unmatched
  // view. Keep the fish's momentum and its own learned response.
  O.cross(m)
  const b=structuredClone(c)
  b.hydro.eye=m
  const predicted=O.predict(m,request)
  p.hydro.optic=m.body?'split':'learn'
  const travel=[]
  let applied
  for(let t=leave;t<finish;t++){
   const a={thrust:request}
   O.plan(p,b,a)
   applied=a.thrust
   travel.push(stroke(p,b,t,a.thrust,fin,0))
  }
  delete p.hydro.optic
  const target=speed(c)*request
  const late=travel.slice(-4).reduce((v,x)=>v+x,0)/4
  return {predicted,actual:target*fin,applied,travel,target,late,error:Math.abs(late/target-1)}
 }
 function run(arena,index,factor=.7,request=.4,otherFin=1){
  const p=pool(arena),a=fish(arena.cells[index]),b=fish(arena.cells[index])
  const models=causes.map(()=>Object.fromEntries(modes.map(k=>[k,O.hatch(k==='learn'?'learn':'split')])))
  const frames=[]
  let maxDelta=0,views=0
  for(let t=0;t<leave;t++){
   const left=K.glimpse(p,a,114),right=K.glimpse(p,b,114)
   if(left.length!==right.length||left.some((o,i)=>o.kind!==right[i].kind||
     o.front!==right[i].front||o.side!==right[i].side))throw Error('Landmark mismatch at '+t)
   views+=left.length
   const step=stroke(p,a,t,effort,t<change?1:factor,0)
   // Solve the same implicit drag equation for a current which makes
   // the second fish cover exactly the same distance this stroke.
   const fin=t<change?1:otherFin
   const s=speed(b)*effort*fin,force=s*(.065+.11*s)
   const flow=t<change?0:step-H.damp(0,force-(step-b.body.vx),.065,.11,0)
   const other=stroke(p,b,t,effort,fin,flow)
   maxDelta=Math.max(maxDelta,Math.abs(step-other))
   const skin=[a.hydro.flow,b.hydro.flow],snapshot=[]
   for(const [i,eyes] of models.entries()){
    for(const k of modes){
     const m=eyes[k]
     O.advance(m,i?right:left,skin[k==='swap'&&t>=change?1-i:i],0,0,0,effort,k!=='freeze'||t<change)
    }
    snapshot.push(Object.fromEntries(modes.map(k=>{
     const m=eyes[k]
     return [k,{body:m.response,drift:m.driftF,samples:m.samples}]
    })))
   }
   frames.push({step,flow,fish:snapshot})
  }
  const rows=models.map((eyes,i)=>Object.fromEntries(modes.map(k=>{
   const m=eyes[k]
   const body=m.response,drift=m.driftF,prior=m.reference
   const prediction=O.predict(m,request)
   return [k,{body,drift,prior,prediction,...transfer(p,i?b:a,m,i?otherFin:factor,request)}]
  })))
  return {frames,rows,maxDelta,views}
 }
 return {change,leave,finish,effort,modes,causes,run,lane:L.lane}
})()
if(typeof module!=='undefined')module.exports=BodyCurrent
