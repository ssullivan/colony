'use strict'
// How fast is the reef closing compared with the water passing the skin?
// The observations are taken together, before the next motor command.
const Closing=(()=>{
 const span=12
 const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
 // Keep one short track of a visually consistent, nearly head-on approach.
 // Work in a local frame. No target id, clock, position or current field.
 function track(last,view,forward){
  if(!view||Math.abs(view.bearing)>.375||Math.abs(view.down)>.4*view.range)return null
  const {range,bearing,down}=view
  const pressure=Math.round(64*forward)/64
  if(!last||Math.abs(range-last.range)>8||Math.abs(bearing-last.bearing)>.25||Math.abs(down-last.down)>4)
   return {range,bearing,down,pressure,history:[0],drift:0}
  // Estimate the last stroke from two rounded, filtered receptor readings.
  const slip=3*Math.atanh(clamp((pressure-.72*last.pressure)/.28,-.94,.94))
  // Accumulated discrepancy between visual range loss and water travel,
  // expressed relative to now so there is no unbounded position estimate.
  const diff=last.range-range-slip
  const history=last.history.slice(-span).map(x=>x+diff)
  history.push(0)
  const n=history.length
  let drift=0
  if(n>=9){
   for(let i=0;i<n;i++)drift+=history[i]*((n-1)/2-i)
   drift=clamp(drift*12/(n*(n*n-1)),-.8,.8)
  }
  return {range,bearing,down,pressure,history,drift}
 }
 function command(base,drift){
  const adjust=Math.sign(drift)*Math.max(0,Math.abs(drift)-.07)
  return clamp(base*(1-1.25*adjust),.03,.9)
 }
 return {track,command,span}
})()
if(typeof module!=='undefined')module.exports=Closing
