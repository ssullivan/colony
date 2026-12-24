'use strict'
importScripts('cortex.js?v=16','metaclock.js?v=18','calibration.js?v=19.1','skepticism.js?v=20.1','dreaming.js?v=20.1','temporal.js?v=20.1','dream-trial.js?v=19.1')
onmessage=({data:n})=>{
 for(const seed of DreamTrial.seeds){
  const iter=DreamTrial.study(seed,n)
  let step
  do step=iter.next();while(!step.done)
  postMessage({result:{seed,...step.value}})
 }
}
