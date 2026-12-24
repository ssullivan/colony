'use strict'

// Three explanations for a safe bloom. All times come from observed edges
// in the swimmer's own history. No world time, schedule or future labels.
const Skepticism=(()=>{
 const labels=['Original forecast','Cue delay','Bloom rhythm']
 const horizon=120,fee=.0015
 function create(mode){
  return {mode,loss:[0,0,0],cue:false,on:false,signal:null,bloom:null,delay:null,
   period:null,width:null,alarm:0,changes:0,last:null,seen:0,history:[]}
 }
 function equip(p,mode='adaptive'){
  p.reasoning=mode
  if(mode!=='off')for(const c of p.cells)c.mind.reason=create(mode)
  return p
 }
 function observe(s,age,cue,on){
  if(cue&&!s.cue)s.signal=age
  if(on&&!s.on){
   if(s.bloom!==null)s.period=age-s.bloom
   s.delay=s.signal===null?null:age-s.signal
   s.signal=null
   s.bloom=age
  }
  if(!on&&s.on)s.width=age-s.bloom
  s.on=on;s.cue=cue
 }
 function weights(s){
  if(s.mode==='fixed')return [1/3,1/3,1/3]
  const mass=s.loss.map(v=>Math.exp(-1.25*v))
  const total=mass[0]+mass[1]+mass[2]
  return mass.map(v=>.03+.91*v/total)
 }
 function issue(s,age,base){
  // Until an explanation has been observed, defer to the original estimate.
  // Allow one sampling interval of uncertainty around either edge.
  function window(start){
   if(s.width===null||start===null)return base
   const offset=age+horizon-start
   const edge=Math.min(offset,s.width-offset)
   return .035+.87*Math.max(0,Math.min(1,.5+edge/16))
  }
  const byCue=s.delay===null?base:s.signal===null ? .035:window(s.signal+s.delay)
  const byPeriod=window(s.period===null?null:s.bloom+s.period)
  const values=[base,byCue,byPeriod],mix=weights(s)
  const value=values.reduce((sum,v,i)=>sum+v*mix[i],0)
  return {values,value}
 }
 function confirm(s,ticket,label,age){
  s.seen++
  // Sustained confident mistakes reduce the influence of old scores.
  // Preserve the timing models so they can regain support later.
  const loss=(ticket.value-label)**2
  if(s.mode==='adaptive'){
   s.alarm=Math.max(0,.90*s.alarm+loss-.12)
   if(s.alarm>1.35){
    s.changes++
    s.last=age
    s.alarm=0
    s.loss=s.loss.map(v=>v*.15)
   }
  }
  for(let i=0;i<3;i++)s.loss[i]=.98*s.loss[i]+(ticket.values[i]-label)**2
  s.history.push({age,label,value:ticket.value,values:ticket.values})
  if(s.history.length>100)s.history.shift()
 }
 return {labels,create,equip,observe,weights,issue,confirm,fee}
})()
if(typeof module!=='undefined')module.exports=Skepticism
