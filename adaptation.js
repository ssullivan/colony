'use strict'

// Only the learning rule is inherited. Memories remain individual. A
// separate stream keeps changes to the rule out of food and body draws.
const Adaptation=(()=>{
 const original={rate:1,span:240,reset:0}
 const limits={rate:[.15,1],span:[70,600],reset:[0,1]}
 function draw(p){
  p.adaptState??=(p.state^0x65958331)>>>0
  p.adaptState=(Math.imul(p.adaptState,1664525)+1013904223)>>>0
  return p.adaptState/4294967296
 }
 function inherit(p,parent){
  if(!p.adapt)return parent?.rule
  const rule={}
  for(const [key,[min,max]] of Object.entries(limits)){
   let value=parent?(parent.rule||original)[key]:min+(max-min)*draw(p)
   if(parent&&draw(p)<.35)value+=(max-min)*.32*(draw(p)-draw(p))
   const clipped=Math.max(min,Math.min(max,value))
   rule[key]=key==='span'?Math.round(clipped):Math.round(clipped*100)/100
  }
  return rule
 }
 function recall(c,kind,t){
  const sample=c.tastes?.[kind]
  if(!sample)return 0
  const span=c.rule?.span??original.span
  const age=t-sample.t
  if(age>=span)return 0
  return (sample.value-22)/16*(1-age/span)
 }
 function learn(c,kind,value,t){
  c.tastes??=[null,null,null]
  const rule=c.rule||original
  const prior=22+16*recall(c,kind,t)
  // A surprising meal can weaken confidence in other old tastes.
  // Nothing in the update can see their actual values or a switch time.
  const surprise=rule.reset*Math.min(1,Math.abs(value-prior)/44)
  if(surprise)for(let k=0;k<c.tastes.length;k++){
   const other=c.tastes[k]
   if(other&&k!==kind)other.value+=(22-other.value)*surprise
  }
  c.tastes[kind]={value:prior+rule.rate*(value-prior),t}
 }
 return {original,limits,inherit,recall,learn}
})()
if(typeof module!=='undefined')module.exports=Adaptation
