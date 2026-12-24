'use strict'

// Two overlapping light responses address an inhibitory memory. Keep their
// squared sum at one so a lesson in steady light has the same learning rate
// anywhere in the column. No depth, basin, time, animal ID or role is read.
const Safety=(()=>{
 const M=typeof module==='undefined'?Mushroom:require('./mushroom')
 const modes={observe:'Watch light',paired:'Learn both in light',renew:'Learn safety in light',pooled:'Ignore light',invert:'Reverse light at recall'}
 const clip=x=>Math.max(0,Math.min(1,x))
 function light(sun){return clip(Math.log(Math.max(.03,sun)/.03)/Math.log(12))}
 const blank=()=>Array(M.units).fill(0)
 function read(memory,q,light,lesion){
  const angle=light*Math.PI/2,dark=Math.cos(angle),bright=Math.sin(angle)
  let alarm=0,safe=0
  if(memory&&q.code){
   for(const i of q.code){
    if(lesion!=='alarm'&&memory.alarm)alarm+=memory.alarmBright?
     dark*memory.alarm[i]+bright*memory.alarmBright[i]:memory.alarm[i]
    if(lesion!=='safe'&&memory.dark)safe+=dark*memory.dark[i]+bright*memory.bright[i]
   }
   alarm/=q.code.length;safe/=q.code.length
  }
  return {light,alarm,safe,value:clip(q.risk+alarm-safe)}
 }
 // Quiet experience can inhibit an alarm without writing over its weight.
 // When danger returns, release inhibition only if the alarm weight saturates.
 function fit(memory,q,y){
  if(!q.code)return
  const light=q.safety.light,angle=light*Math.PI/2
  const dark=Math.cos(angle),bright=Math.sin(angle)
  const delta=.48*(y-read(memory,q,light).value)
  if(!delta)return
  if(y){
   memory.alarm??=blank()
   if(q.safety.paired)memory.alarmBright??=blank()
  }
  if(!y&&!memory.dark){memory.dark=blank();memory.bright=blank()}
  for(const i of q.code){
   let inhibit=-delta
   if(y&&memory.alarmBright){
    const a=memory.alarm[i],b=memory.alarmBright[i]
    memory.alarm[i]=clip(a+dark*delta)
    memory.alarmBright[i]=clip(b+bright*delta)
    const gained=dark*(memory.alarm[i]-a)+bright*(memory.alarmBright[i]-b)
    inhibit=gained<delta-1e-12?gained-delta:0
   }else if(y){
    const d=memory.alarm[i]+delta
    memory.alarm[i]=clip(d)
    inhibit=Math.min(0,1-d)
   }
   if(inhibit&&memory.dark){
    memory.dark[i]=clip(memory.dark[i]+dark*inhibit)
    memory.bright[i]=clip(memory.bright[i]+bright*inhibit)
   }
  }
 }
 function issue(m,q,sun,mode){
  const level=mode==='pooled'?0:light(sun)
  q.safety=read(m.safety,q,level)
  if(mode==='paired')q.safety.paired=true
  return mode==='invert'?read(m.safety,q,1-level).value:q.safety.value
 }
 function settle(m,q,y){
  const s=m.safety??={samples:0,loss:0,changed:0}
  s.samples++
  s.loss+=(q.safety.value-y)**2
  if((q.safety.value>=.15)!==(q.value>=.15))s.changed++
  fit(s,q,y)
 }
 return {modes,light,read,fit,issue,settle}
})()
if(typeof module!=='undefined')module.exports=Safety
