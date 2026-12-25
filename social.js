'use strict'

// Recognition uses an idealized stable signature carried by a received
// pulse. The receiver never looks up the sender's role, family or health.
const Social=(()=>{
 const expectations=typeof module==='undefined'?(typeof Expectations==='undefined'?null:Expectations):require('./expectations')
 const results=new WeakMap()
 const minimum=.04,fee=.0018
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
  t.mind.social=empty()
 }
 function enable(p,mode='individual'){
  if(!p.integrated||!p.language||p.social)return p
  p.social={mode,seed:(p.state^0x4be17f25)>>>0,since:p.t,completed:0,repeat:0,energy:0,
   predictionError:0,anonymousError:0}
  for(const c of p.cells)hatch(p,c)
  return p
 }
 function traits(c){
  const [rate,retention,attention]=c.temporal.g.social
  return {rate:.16+.54*rate,half:180+1020*retention,attention:.3+.7*attention}
 }
 const calls=typeof module==='undefined'?Communication:require('./communication')
 const {code,fade,width,windowTicks}=calls
 const outputs=5
 function empty(){
  return {w:{voice:Array(outputs*width).fill(0),channel:Array(outputs*6).fill(0),at:0},
   pending:null,completed:0,repeat:0}
 }
 function read(weights,inputs,scale){
  const out=[0,0,0,0,0]
  for(const j of inputs)for(let k=0;k<outputs;k++)out[k]+=weights[j*outputs+k]*scale/inputs.length
  return out
 }
 function train(weights,inputs,target,rate){
  const out=read(weights,inputs,1)
  for(const j of inputs)for(let k=0;k<outputs;k++){
   const i=j*outputs+k
   weights[i]=clamp(weights[i]+(k===0?1:rate)*(target[k]-out[k]),-2,2)
  }
 }
 function predict(c,id,k,now,individual){
  const {w}=c.temporal.mind.social,genes=traits(c),scale=fade(w,now,genes)
  const channel=read(w.channel,[k],scale)
  const voice=individual&&id>=0?read(w.voice,code(id),scale):[0,0,0,0,0]
  const known=voice[0]>.58,confidence=known?clamp(voice[0]):0
  const anonymous=channel[1],value=clamp(anonymous+confidence*(voice[1]-anonymous),-1,1)
  return {anonymous,value,attention:genes.attention*value,known,confidence,
   channel:channel.slice(2),caller:voice.slice(2).map(v=>confidence*v)}
 }
 function learn(w,r,now,genes,reward){
  const scale=fade(w,now,genes)
  for(const weights of [w.channel,w.voice])for(let i=0;i<weights.length;i++)weights[i]*=scale
  w.at=now
  const target=[1,reward,+(r.food>0),+(r.danger>0),(r.poor||0)/windowTicks]
  train(w.channel,[r.k],target,genes.rate)
  if(r.id!=null)train(w.voice,code(r.id),target,genes.rate)
 }
 // Pure observation. The strongest raw pulse starts the next trial, so
 // paying more attention to an individual cannot change which one is scored.
 function observe(p,c,e,level,bearing,hunger=0,context=[]){
  const k=(e.kind==='sound'?0:3)+e.band
  const estimate=predict(c,e.id,k,p.t,p.social.mode==='individual')
  const info={id:e.id,k,level,bearing,...estimate}
  if(calls.listening(p,c))info.meaning=calls.meaning(p,c,e.id,k,traits(c))
  if(p.outcomes){
   const s=c.temporal.mind.social,genes=traits(c)
   Object.assign(info,expectations.predict(s.w,estimate.channel,estimate.caller,context))
   if(p.outcomes.policy!=='score'){
    const skill=p.outcomes.policy==='selective'?(s.w.skill||[0,0,0]):null
    expectations.weigh(info,hunger,c.body,genes.attention,skill)
   }
  }
  if(p.social.words==='nudge'&&info.meaning!=null)info.attention=info.bias=info.meaning
  return info
 }
 function steer(a,contact){
  if(!contact||!contact.attention)return
  const bias=(contact.bias??contact.attention)*Math.sqrt(contact.level)
  a.turn=clamp(a.turn+.5*bias*contact.bearing,-1,1)
  a.thrust=clamp(a.thrust+.14*(contact.effort==null?bias:contact.effort*Math.sqrt(contact.level)))
 }
 // Called after all attacks and feeding are resolved. Only later awake
 // ticks count. Conception, basal metabolism and sensor costs aren't meals.
 function finish(p,c,a){
  const sys=p.social,s=c.temporal.mind.social
  if(!p.memory){
   if(s.completed||s.pending||s.w.words||s.mark||s.orient)c.temporal.mind.social=empty()
   return
  }
  calls.commit(s,c,a)
  if(a.mark||s.mark)calls.consolidate(p,c,a,traits(c))
  if(!p.signals||p.language.deaf){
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
    learn(s.w,r,p.t,genes,reward)
    if(calls.listening(p,c))calls.learnWord(s.w,r,p.t,genes)
    if(p.outcomes)expectations.finish(p,s.w,r,genes,windowTicks)
    s.completed++;sys.completed++
    if(r.known){s.repeat++;sys.repeat++}
    sys.predictionError+=(reward-r.value)**2
    sys.anonymousError+=(reward-r.anonymous)**2
    results.set(s,{reward,food:r.food,value:r.value,known:r.known})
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
 return {displayLog:results,last:s=>results.get(s),empty,windowTicks,minimum,fee,enable,hatch,traits,predict,observe,steer,finish}
})()
if(typeof module!=='undefined')module.exports=Social
