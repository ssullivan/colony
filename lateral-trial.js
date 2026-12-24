'use strict'

// Detached reflex preparation. Present the same amplitude from the same
// angle. The compact and broad sources excite different receptors.
const RippleTrial=(()=>{
 const L=typeof module==='undefined'?Lateral:require('./lateral')
 const P=typeof module==='undefined'?Pain:require('./pain')
 const names=['Surge','Snap']
 function tank(p,c,mode){
  const copy={id:c.id,x:100,y:100,z:60,a:0,pitch:0,age:1,
   pain:{wires:c.pain.wires.slice(),levels:Array(8).fill(0),acute:Array(8).fill(0),sore:Array(8).fill(0)}}
  const q={cells:[copy],pursuit:true,social:true,pain:{mode:'local'},memory:true,reinforce:true,seed:p.seed}
  L.enable({basins:[q]},mode)
  if(c.lateral)copy.lateral.genes=c.lateral.genes.slice()
  return q
 }
 const group=(p,c)=>Object.keys(L.modes).map(mode=>tank(p,c,mode))
 function present(q,band,hurt=false){
  const c=q.cells[0],m=c.lateral
  const a={integration:{next:{asleep:false},sky:{}},turn:0,thrust:.5,dive:0}
  const nerves=Array(24).fill(0)
  const distance=band?9:11
  L.deliver(q,{x:100,y:100+distance,z:60},band?5:17,1)
  if(hurt)P.pulse(c,3,.8)
  const r=L.read(q,c,nerves)
  P.reflex(a,P.sense(q,c))
  L.reflex(q,c,a,r)
  L.commit(q,c,a)
  // Keep filter state and the animal's inherited traits. Clear the
  // staged discomfort before the next independent presentation.
  for(const k of ['levels','acute','sore'])c.pain[k].fill(0)
  m.skin=0
  c.age+=12
  return {amp:r.amp,signal:r.signal,threshold:r.threshold,fired:!!a.startled,
   hurt:!!a.withdraw,turn:a.turn,projection:Math.hypot(...nerves)}
 }
 function probe(q,band){return present(structuredClone(q),band)}
 function wait(g,ticks=400){for(const q of g)q.cells[0].age+=ticks}
 return {names,group,tank,present,probe,wait}
})()
if(typeof module!=='undefined')module.exports=RippleTrial
