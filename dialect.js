'use strict'

// Two inherited ways to recover from a recoil. The first pose, skin
// sensation and propulsion are unchanged. Only the tail's release differs.
const Dialect=(()=>{
 const modes={shortcut:'Held means danger',neutral:'No distinction',pooled:'Pool both tails',local:'Learn by tail'}
 const tails=['Fork','Fan']
 const span=150
 function hash(s){
  let v=2166136261
  for(const ch of s)v=Math.imul(v^ch.charCodeAt(0),16777619)
  return v>>>0
 }
 function born(c,s,parent){
  const tail=parent?.anemone.fin?.tail??(hash('fin/'+s.fins.seed+'/'+c.id)>>>9&1)
  c.anemone.fin={tail,quick:tail===s.fins.quick,last:false,hold:false}
 }
 function enable(w,mode){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown tail rule')
  const seed=w.basins[0].seed
  const quick=hash('release/'+seed)&1
  for(const p of w.basins){
   const s=p.anemones
   if(s?.mode!=='faces'||s.mirror!=='motion'||!p.lateral)throw Error('Enable second look first')
   s.fins={seed,quick,mode}
   delete s.follow
   for(const c of p.cells)if(!c.anemone.fin)born(c,s)
  }
 }
 function posture(c,a){
  const m=c.anemone,f=m.fin,withdraw=!!a?.withdraw
  const relax=Math.max(0,(m.bend||0)-.25)
  if(!f.quick)m.bend=withdraw||a?.startled?1:relax
  else{
   // Release after the onset of a sustained withdrawal. A pressure
   // startle recruits a second stroke of muscular bracing instead.
   m.bend=withdraw&&!f.last||a?.startled||f.hold?1:relax
   f.hold=!!a?.startled
  }
  f.last=withdraw
 }
 // Below here only visible tail shape, duration and the observer's
 // own sensations are available. No ID or response type reaches memory.
 const bin=()=>({n:0,weight:0})
 function memory(){
  return {by:[bin(),bin()],pool:bin(),touch:Array(4).fill(null),wait:Array(4).fill(null),
   self:0,prior:0,later:0,watched:0,last:null}
 }
 function teach(m,tail,held,hurt,source){
  for(const cell of [m.by[tail],m.pool]){
   cell.weight=.75*cell.weight+(held===hurt?1:-1)
   cell.n++
  }
  m[source]++
 }
 function own(ctx,tail,held,ache){
  teach(ctx.dialect??=memory(),tail,held,ache,'self')
 }
 // One touch can validate one nearby sighting of the same pigment,
 // before or after contact. Both records are consumed when paired.
 function touch(ctx,k,pulse,age){
  const m=ctx.dialect??=memory(),v=m.wait[k],hurt=pulse>.15
  m.wait[k]=null
  if(v&&age>v.age&&age-v.age<=span){
   teach(m,v.tail,v.held,hurt,'later')
   m.touch[k]=null
  }else m.touch[k]={age,hurt}
 }
 const predict=(cell,held)=>.5+(held?1:-1)*.37*Math.tanh(1.35*cell.weight)
 function read(ctx,mode,tail,held,k,age){
  const m=ctx.dialect??=memory()
  if(held==null||tail==null)return .8
  const scores={shortcut:held?.8:.2,neutral:.5,pooled:predict(m.pool,held),
   local:predict(m.by[tail],held),swapped:predict(m.by[1-tail],held)}
  const prev=m.touch[k]
  m.watched++
  m.last={tail,k,age,held,mode,scores,n:m.by[tail].n}
  // Score first. A familiar color can teach the NEXT interpretation.
  m.touch[k]=null
  if(prev&&age>prev.age&&age-prev.age<=span){
   teach(m,tail,held,prev.hurt,'prior')
   m.wait[k]=null
  }else m.wait[k]={tail,held,age}
  return scores[mode]
 }
 return {modes,tails,span,enable,born,posture,memory,own,touch,read,predict}
})()
if(typeof module!=='undefined')module.exports=Dialect
