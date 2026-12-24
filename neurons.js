'use strict'

// Counts are pooled by birth generation. A site records where the swimmer
// was born, even if it later leaves that habitat or switches roles.
const Neurons=(()=>{
 const net=typeof module==='undefined'?Cortex:require('./cortex.js')
 function rng(p){
  p.neuronState??=(p.geneState^0x74616e68)>>>0
  return ()=>{p.neuronState=(Math.imul(p.neuronState,1664525)+1013904223)>>>0;return p.neuronState/4294967296}
 }
 function count(brain,counts){
  for(let i=0;i<brain.layers.length;i++){
   for(let k=0;k<net.width(brain,i);k++)counts[net.gene(brain,i,k)&7]++
  }
 }
 function add(groups,key,brain){
  const group=groups[key]??={n:0,counts:Array(8).fill(0)}
  group.n++
  count(brain,group.counts)
 }
 function record(p,c,cave){
  if(!c.deep||!p.cohorts)return
  const cohorts=p.cohorts
  const generation=cohorts[c.gen]??={}
  add(generation,'all',c.deep)
  add(generation,p.predation&&c.hunter?'hunter':'grazer',c.deep)
  add(generation,cave?'cave':'open',c.deep)
  const keys=Object.keys(cohorts)
  if(keys.length>101)delete cohorts[keys[0]]
 }
 return {rng,count,add,record}
})()
if(typeof module!=='undefined')module.exports=Neurons
