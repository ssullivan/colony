'use strict'
importScripts(...['habitat','cortex','plasticity','cognition','adaptation','regions','changing','neurons','pond','ecosystems'].map(s=>s+'.js?v=14'))
onmessage=({data:{seed,regime,cost,repeat,days,variants,adapt}})=>{
 const pool=Ecosystems.create(seed,regime,cost,repeat,variants,adapt)
 for(let day=1;day<=days;day++){
  const groups=Ecosystems.advance(pool,day*100)
  postMessage({day,groups})
 }
}
