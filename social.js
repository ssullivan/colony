'use strict'

// Recognition uses an idealized stable signature carried by a received
// pulse. The receiver never looks up the sender's role, family or health.
const Social=(()=>{
 const expectations=typeof module==='undefined'?(typeof Expectations==='undefined'?null:Expectations):require('./expectations')
 const limit=8,windowTicks=24,minimum=.04,fee=.0018
 const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
 function hatch(p,c,parent){
  const t=c.temporal,old=parent?.temporal.g.social
  // Separate stream keeps underlying body, brain and world draws matched.
  let state=(p.social.seed^Math.imul(c.id,0x34a19b17))>>>0
  function draw(){
   state=(Math.imul(state,1664525)+1013904223)>>>0
   return state/4294967296
  }
  t.g.social=Array.from({length:3},(_,i)=>old?clamp(old[i]+.18*(draw()-draw())):draw())
  t.mind.social={contacts:[],channels:Array.from({length:6},()=>({value:0,n:0})),
   pending:null,last:null,completed:0,repeat:0}
 }
 function enable(p,mode='individual'){
  if(!p.integrated||!p.language||p.social)return p
  p.social={mode,seed:(p.state^0x4be17f25)>>>0,since:p.t,completed:0,repeat:0,energy:0,
   predictionError:0,anonymousError:0,evictions:0}
  for(const c of p.cells)hatch(p,c)
  return p
 }
 function traits(c){
  const [rate,retention,attention]=c.temporal.g.social
  return {rate:.16+.54*rate,half:180+1020*retention,attention:.3+.7*attention}
 }
 function lookup(s,id){return s.contacts.find(r=>r.id===id)}
 function opinion(row,now,genes){
  return row?.n?row.value*2**(-Math.max(0,now-row.updated)/genes.half):0
 }
 function predict(c,id,k,now,individual){
  const s=c.temporal.mind.social,genes=traits(c),row=individual&&lookup(s,id)
  const anonymous=opinion(s.channels[k],now,genes)
  const familiarity=row?.n?row.n/(row.n+1):0
  const value=anonymous+familiarity*(opinion(row,now,genes)-anonymous)
  return {anonymous,value,attention:genes.attention*value,known:familiarity>0}
 }
 // Pure observation. The strongest raw pulse starts the next trial, so
 // paying more attention to an individual cannot change which one is scored.
 function observe(p,c,e,level,bearing,hunger=0,context=[]){
  const k=(e.kind==='sound'?0:3)+e.band
  const estimate=predict(c,e.id,k,p.t,p.social.mode==='individual')
  const info={id:e.id,k,level,bearing,...estimate}
  if(p.outcomes){
   const s=c.temporal.mind.social,genes=traits(c)
   Object.assign(info,expectations.predict(s,estimate.known?lookup(s,e.id):null,k,p.t,genes,context))
   if(p.outcomes.policy!=='score'){
    const skill=p.outcomes.policy==='selective'?(s.skill||[0,0,0]):null
    expectations.weigh(info,hunger,c.body,genes.attention,skill)
   }
  }
  return info
 }
 function steer(a,contact){
  if(!contact||!contact.attention)return
  const bias=(contact.bias??contact.attention)*Math.sqrt(contact.level)
  a.turn=clamp(a.turn+.5*bias*contact.bearing,-1,1)
  a.thrust=clamp(a.thrust+.14*(contact.effort==null?bias:contact.effort*Math.sqrt(contact.level)))
 }
 function learn(row,reward,now,genes){
  const prior=opinion(row,now,genes)
  row.value=prior+genes.rate*(reward-prior)
  row.updated=now;row.n++
 }
 // Called after all attacks and feeding are resolved. Only later awake
 // ticks count. Conception, basal metabolism and sensor costs aren't meals.
 function finish(p,c,a){
  const sys=p.social,s=c.temporal.mind.social
  if(!p.memory||!p.signals||p.language.deaf){
   s.pending=null
   return
  }
  if(c.temporal.asleep||!p.reinforce||p.frozen){
   s.pending=null
   return
  }
  const r=s.pending
  if(r){
   if(p.outcomes)r.poor+=+a.poor
   r.food+=a.intake||0
   r.danger+=+a.integration.sky.hazard
   if(p.t-r.start>=windowTicks){
    const reward=clamp(r.food/32-.8*Math.min(1,r.danger/6),-1,1)
    const genes=traits(c)
    learn(s.channels[r.k],reward,p.t,genes)
    if(sys.mode==='individual'){
     let row=lookup(s,r.id)
     if(row)s.contacts.splice(s.contacts.indexOf(row),1)
     else row={id:r.id,n:0,value:0,food:0,danger:0}
     row.food+=r.food;row.danger+=r.danger;row.k=r.k
     learn(row,reward,p.t,genes)
     s.contacts.unshift(row)
     if(s.contacts.length>limit){s.contacts.pop();sys.evictions++}
    }
    if(p.outcomes)expectations.finish(p,s,r,sys.mode==='individual'?s.contacts[0]:null,genes,windowTicks)
    s.completed++;sys.completed++
    if(r.known){s.repeat++;sys.repeat++}
    sys.predictionError+=(reward-r.value)**2
    sys.anonymousError+=(reward-r.anonymous)**2
    s.last={...r,reward,at:p.t}
    s.pending=null
   }
  }
  if(!s.pending&&a.contact){
   const {id,k,known,anonymous,value}=a.contact
   s.pending={id:sys.mode==='individual'?id:null,k,known,anonymous,value,start:p.t,food:0,danger:0}
   if(p.outcomes)Object.assign(s.pending,{
    forecast:a.contact.forecast,local:a.contact.local,features:a.contact.features,prior:a.contact.prior,
    hazard:a.integration.sky.hazard,poor:0})
  }
 }
 return {limit,windowTicks,minimum,fee,enable,hatch,traits,lookup,opinion,predict,observe,steer,finish}
})()
if(typeof module!=='undefined')module.exports=Social
