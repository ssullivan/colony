'use strict'

// Observer only. Copies include both ecosystems and all random streams.
// Discard the partial bout in the copy and hold only this swimmer's
// adviser fixed for a single bout. Sleep cancels it. An optional follow-up
// lets the animal choose for itself again without extending the intervention.
const JudgmentTrial=(()=>{
 const J=typeof module==='undefined'?Judgment:require('./judgment')
 const T=typeof module==='undefined'?Passage:require('./passage')
 function find(w,id){
  for(const p of w.basins){
   const c=p.cells.find(c=>c.id===id)
   if(c)return {p,c}
  }
 }
 function point(p,c){
  return {i:p.basin.i,x:c.x,y:c.y,z:c.z,a:c.a,hunger:c.body.hunger,breath:c.body.breath,distress:c.body.distress}
 }
 const horizon=160
 function begin(w,id,arm,until=J.duration){
  const copy=structuredClone(w)
  const {p,c}=find(copy,id)
  const completed=c.review.completed
  c.review.active=null
  c.review.override=arm
  const path=[point(p,c)]
  let status='swimming',ticks=0,reward=null,good=0,bad=0,threats=0,ended=null,died=null
  function step(){
   if(died||ticks>=until||(until===J.duration&&ended))return false
   T.advance(copy);ticks++
   const current=find(copy,id)
   if(!current){
    died=ticks
    if(!ended){status='died';ended=ticks}
    return false
   }
   path.push(point(current.p,c))
   if(!ended){
    if(c.temporal.asleep){status='slept';ended=ticks}
    else if((ticks<J.duration&&!c.review.active)||(ticks===J.duration&&c.review.completed!==completed+1)){
     status='paused';ended=ticks
    }else if(ticks===J.duration){
     const bout=c.review.history[0]
     ended=ticks;status='complete';reward=bout.reward
     good=bout.good;bad=bout.bad;threats=bout.threats
    }
    if(ended)delete c.review.override
   }
   return ticks<until&&(!ended||until>J.duration)
  }
  function result(){return {arm,status,ticks,ended,died,reward,good,bad,threats,path}}
  return {step,result}
 }
 return {find,begin,horizon}
})()
if(typeof module!=='undefined')module.exports=JudgmentTrial
