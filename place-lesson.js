'use strict'
// Synthetic sensory lesson for the observatory. No weights are preset.
// Units are perceived displacement per stroke. All three probes use the
// same pose and motor state, changing only the synapses in a copy.
const PlaceLesson=(()=>{
 const C=typeof module==='undefined'?PlaceCells:require('./place-cells')
 const pressure=.75
 function teach(side=-1){
  const m=C.hatch()
  function swim(n,front,lateral,ate=false){
   for(let i=0;i<n;i++)C.step(m,{turn:0,front,side:lateral,pressure,near:!front&&!lateral,
    effort:.9,dive:0,change:0,ate:ate&&i===0,air:false})
  }
  swim(72,2,0)
  swim(42,0,2*side,true)
  swim(72,-2,0)
  swim(42,0,-2*side)
  swim(24,2,0)
  swim(17,0,0)
  const before=structuredClone(m.w)
  swim(24,0,0)
  return {m,before}
 }
 function probe({m,before},mode){
  const twin=structuredClone(m)
  if(mode==='open')twin.w.link=structuredClone(before.link)
  if(mode==='erase')twin.w.link=twin.w.link.map(()=>({}))
  return {twin,move:C.cue(twin,pressure)}
 }
 return {teach,probe,pressure}
})()
if(typeof module!=='undefined')module.exports=PlaceLesson
