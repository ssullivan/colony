'use strict'

// Observer only. Every branch waits for the same next decision, makes
// one intervention and returns control to the copy's ordinary policy.
const ImaginationTrial=(()=>{
 const I=typeof module==='undefined'?Imagination:require('./imagination')
 const T=typeof module==='undefined'?Passage:require('./passage')
 const find=(typeof module==='undefined'?JudgmentTrial:require('./judgment-trial')).find
 const duration=I.horizons.at(-1)
 function begin(w,id,arm,wait=48){
  const copy=structuredClone(w),{c}=find(copy,id),m=c.imagine
  m.override=arm
  let elapsed=0,decision
  const result={arm,path:[],status:'waiting'}
  function step(){
   const {x,y,z}=c
   T.advance(copy);elapsed++
   const current=find(copy,id)
   if(!current){
    if(decision)result.died=result.path.length
    else result.status='lost before choice'
    return false
   }
   if(!decision){
    if(m.override!=null){
     if(elapsed<wait)return true
     result.status='no choice'
     return false
    }
    decision=m.last
    result.start=decision.start
    const issued=c.personal?.queue.find(r=>r.start===decision.start)
    if(issued)result.personal={value:issued.value,base:issued.base,best:issued.best}
    result.path.push([...decision.now,z,x,y])
    if(arm===3){
     const record=current.p.silt?.recent.find(e=>e.id===id&&e.t===decision.start)
     if(record){result.sweep=record;result.cloud=[]}
    }
    result.status='swimming'
   }
   if(result.sweep){
    const cloud=copy.basins.flatMap(p=>p.silt.clouds).find(o=>o.t===decision.start&&o.id===id)
    if(cloud)result.cloud.push([cloud.x,cloud.y,cloud.z])
   }
   const t=result.path.length
   result.path.push([c.body.hunger,c.body.breath,c.body.distress,c.gut.nausea,m.hazard,c.z,c.x,c.y])
   // The personal model samples before the next stroke, eight complete
   // ticks from launch. The older movement plot samples after motion.
   if(result.personal&&t===I.duration+1){
    const observed=c.personal.history.find(r=>r.start===decision.start)
    if(observed)result.personal.y=observed.y
   }
   if(decision.stop&&!result.stop){
    result.status=decision.stop
    result.stop=t
   }
   if(t===I.duration&&!result.stop)result.status='complete'
   return t<duration
  }
  return {step,result,choice:()=>decision}
 }
 function report(w,id,branches){
  const {c}=find(w,id)
  const q=branches[0].choice()
  if(!q||branches.some(b=>b.result.start!==q.start))return null
  return {id,seed:w.basins[0].seed,start:q.start,mode:w.basins[0].imagination.mode,
   onset:q.onset,chosen:q.intended,best:q.best,explore:q.explore,predictions:q.predictions,
   scores:q.scores,genes:c.imagine.genes,branches:branches.map(b=>b.result)}
 }
 return {duration,begin,report}
})()
if(typeof module!=='undefined')module.exports=ImaginationTrial
