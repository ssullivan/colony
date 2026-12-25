'use strict'
// An inverse motor calibration for a grazer that has never touched film.
// Only copies of motor commands and perceived water motion enter the fit.
const Practice=(()=>{
 const cold=.24
 function initial(){return {weight:1,drive:0,prediction:0,slope:0,steps:0,updates:0}}
 function stroke(m,thrust,flow,clear){
  if(!clear){
   m.steps=0;m.drive=0;m.prediction=0;m.slope=0
   return
  }
  // The first filter follows the animal's momentum. The second follows
  // sensor adaptation. Track the derivative through the second filter.
  m.drive+=.35*(thrust-m.drive)
  const f=Math.tanh(m.weight*m.drive)
  m.prediction+=.28*(f-m.prediction)
  m.slope+=.28*((1-f*f)*m.drive-m.slope)
  if(++m.steps<9||m.slope<.12||flow<=0)return
  const err=Math.round(64*flow)/64-m.prediction
  m.weight=Math.max(.42,Math.min(1.55,m.weight+.19*err*m.slope/(.04+m.slope*m.slope)))
  m.updates++
 }
 // Trust a full estimate after twelve informative strokes. The pressure
 // target is a fixed safety preference. The response to effort is learned.
 function command(m){
  if(!m)return cold
  return cold+Math.min(1,m.updates/12)*(.25/m.weight-cold)
 }
 return {initial,stroke,command,cold}
})()
if(typeof module!=='undefined')module.exports=Practice
