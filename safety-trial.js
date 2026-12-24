'use strict'

// Rehearse a conditioning history on an observer with fresh visual weights.
// Only the learner's light receptor changes. Size, motion and the close
// detector's range are deliberately held fixed in these presentations.
const SafetyTrial=(()=>{
 const T=typeof module==='undefined'?ShadowTrial:require('./shadow-trial')
 const B=typeof module==='undefined'?Safety:require('./safety')
 const shade=.06,sun=.18
 function train(fish,{mode='paired',alarm=sun,safe=shade,passes=4,alternate=false,other=alarm}={}){
  const p=T.tank(fish,[3,3])
  p.shadows.mode=mode
  p.sun=alarm
  T.present(p,0,true)
  for(let i=0;i<passes;i++){
   p.sun=alternate&&i%2?other:safe
   T.present(p,1,false)
  }
  return p
 }
 function test(p,at,bearing=.38,lesion){
  const c=p.cells[0],m=c.shadow.safety
  // Probe isolated copies. No test supplies another delayed lesson.
  const observer={...c,shadow:{...c.shadow}}
  if(m){
   observer.shadow.safety={...m}
   if(lesion==='safe'){
    delete observer.shadow.safety.dark
    delete observer.shadow.safety.bright
   }
   if(lesion==='alarm'){
    delete observer.shadow.safety.alarm
    delete observer.shadow.safety.alarmBright
   }
  }
  const trial={...p,sun:at,bearing,cells:[observer]}
  return T.probe(trial,1,1)
 }
 function sweep(p,probe,lesion){
  const q={code:probe.code,risk:probe.motion}
  const m=p.cells[0].shadow.safety
  return Array.from({length:41},(_,i)=>{
   const l=i/40
   if(!m)return probe.risk
   return B.read(m,q,p.shadows.mode==='pooled'?0:p.shadows.mode==='invert'?1-l:l,lesion).value
  })
 }
 function compare(fish,options={}){
  const p=train(fish,options)
  const pair=[sun,shade].map(at=>test(p,at,options.bearing,options.lesion))
  return {pair,curve:sweep(p,pair[0],options.lesion)}
 }
 return {sun,shade,train,test,compare}
})()
if(typeof module!=='undefined')module.exports=SafetyTrial
