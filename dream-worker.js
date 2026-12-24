'use strict'
importScripts('cortex.js?v=16','metaclock.js?v=18','dreaming.js?v=19','temporal.js?v=19','dream-trial.js?v=19')
onmessage=({data:n})=>{
 for(const seed of DreamTrial.seeds){
  const iter=DreamTrial.study(seed,n)
  let step
  do step=iter.next();while(!step.done)
  postMessage({result:{seed,...step.value}})
 }
}
