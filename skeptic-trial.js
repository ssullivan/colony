'use strict'

// Awake, independent copies, equal fixed reserves. Observe, predict, move,
// then record whether the animal reached the patch. Learning stays on.
const SkepticTrial=(()=>{
 const T=typeof module==='undefined'?Temporal:require('./temporal')
 const D=typeof module==='undefined'?Dreaming:require('./dreaming')
 const S=typeof module==='undefined'?Skepticism:require('./skepticism')
 const M=typeof module==='undefined'?MetaClock:require('./metaclock')
 const modes=['off','fixed','adaptive'],worlds=['shift','steady','rhythm','both']
 const names=['v19.1','Fixed mix','Skeptical']
 const seeds=['coral','egret','inlet','gull','surf','cove']
 const empty=()=>({loss:0,n:0,visits:0,safe:0,idle:0,dry:0,misses:0,alarms:0})
 function* run(source,world,mode){
  const c=structuredClone(source)
  c.x=T.west;c.y=T.mid;c.a=0
  if(mode==='selected'){
   c.mind.reason=Object.assign(S.create('adaptive'),S.traits(c.g.skeptic))
  }else S.equip({cells:[c]},mode)
  const scores=[]
  // Clock changes independently of the cue in the rhythm control.
  const w=D.tide('trial',world==='shift'||world==='both'?'shift':'steady')
  for(let cycle=0;cycle<18;cycle++){
   if((world==='rhythm'||world==='both')&&cycle>=6&&cycle<12){w.period=512;w.open=w.period-100}
   const r=empty(),m=c.mind,prior=m.reason?.changes||0
   const start=m.n,error=m.error
   const period=w.period
   for(let t=0;t<period;t++){
    const sky=D.weather(w),sun=Math.sin(2*Math.PI*w.t/400)
    const input=T.sense(c,sky.on,sun,[sky.cue,+sky.hazard,0])
    c.age++;M.advance(c,sun)
    m.danger=sky.hazard
    D.update(c,sky,sun,2,false)
    T.move(c,input)
    if(sky.on&&!sky.hazard){
     r.safe++
     if(T.near(c,T.east))r.visits++
    }else{
     r.dry++
     if(T.near(c,T.east))r.idle++
    }
    D.advance(w)
   }
   r.loss=m.error-error;r.n=m.n-start;r.misses=Number(!r.visits)
   r.alarms=(m.reason?.changes||0)-prior
   scores.push(r)
   yield
  }
  return scores
 }
 function add(rows){
  const sum=empty()
  for(const r of rows)for(const k in sum)sum[k]+=r[k]
  return sum
 }
 function summary(rows){
  return Array.from({length:18},(_,i)=>add(rows.map(r=>r[i])))
 }
 function* test(source,world){
  const out={}
  for(const mode of modes)out[mode]=yield* run(source,world,mode)
  if(source.g.skeptic)out.selected=yield* run(source,world,'selected')
  return out
 }
 function founder(seed){
  return D.calibrate(T.create(seed,true,'dream'),true)
 }
 // Only the genome crosses from the live tank. Rebuild an empty lifetime
 // and retain the selected genes in place of the founder defaults.
 function newborn(g){
  const c=T.animal(structuredClone(g),1,T.west,T.mid,0)
  M.inherit(c,1);D.inherit(c,1)
  c.g=structuredClone(g)
  // Restore the selected genome's initial rates, without its lifetime revisions.
  c.mind.rate=.04+.31*g.clock[0]
  c.mind.fade=.001+.029*g.clock[1]
  D.calibrate({cells:[c]},true)
  return c
 }
 return {newborn,modes,worlds,names,seeds,test,add,summary,founder}
})()
if(typeof module!=='undefined')module.exports=SkepticTrial
