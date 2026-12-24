'use strict'
// One pupil, two unfamiliar teachers. Demonstrators at test have fresh
// markings. Hold the visible pose constant while changing only tail type.
const FinTrial=(()=>{
 const T=typeof module==='undefined'?LookTrial:require('./mirror-trial')
 const Probe=typeof module==='undefined'?TideTrial:require('./tide-trial')
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const R=typeof module==='undefined'?Turnover:require('./turnover')
 const L=typeof module==='undefined'?Lateral:require('./lateral')
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 function show(p,tail,k,hurt){
  const s=p.anemones,[c,d]=p.cells
  for(const o of p.cells)T.reset(o)
  d.id=-1-2*k-tail
  D.born(d,s,{anemone:{fin:{tail}}})
  s.sting=hurt?[0,2]:[0,1]
  s.beds=[{x:90,y:70,z:52,kind:k,shut:0}]
  p.t++
  N.contact(p,d,T.action())
  const actions=new Map([[c,T.action()],[d,T.action()]])
  L.finish(p,actions);R.finish(p,actions,N)
  p.t++;T.frame(p)
  const first=d.anemone.bend
  p.t++;T.frame(p)
  return {first,second:d.anemone.bend}
 }
 function train(source,fish,quick=1,check=true){
  const p=T.train(source,fish,0),[c]=p.cells,s=p.anemones
  D.enable({basins:[p]},'local')
  s.fins.quick=quick
  D.born(c,s)
  for(const tail of [0,1]){
   show(p,tail,0,true)
   if(check){
    p.t++
    s.beds=[{x:53,y:70,z:52,kind:0,shut:0}]
    N.contact(p,c,T.action())
    c.age++
   }
  }
  return p
 }
 function test(source,tail,mode,held=true,swap=false){
  const p=structuredClone(source),s=p.anemones,[c]=p.cells
  const m=c.anemone.context.dialect
  if(swap)m.by.reverse()
  s.fins.mode=mode
  // The experimenter sets the contact to obtain matched postures.
  // Both gestures are produced through normal pain and ripple reflexes.
  const hurt=held===(tail!==s.fins.quick)
  const pose=show(p,tail,2,hurt)
  const last=m.last
  return {tail,hurt,...pose,held:last.held,warning:last.scores[mode],...Probe.probe(p,2)}
 }
 function compare(source,c,mode='local',held=true,quick=1,check=true,swap=false){
  const p=train(source,c,quick,check)
  return [0,1].map(tail=>test(p,tail,mode,held,swap))
 }
 return {train,test,compare}
})()
if(typeof module!=='undefined')module.exports=FinTrial
