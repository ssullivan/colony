'use strict'
importScripts(...['habitat','cortex','plasticity','cognition','changing','pond','ecosystems'].map(s=>s+'.js?v=11'))
onmessage=({data:{seed,regime,cost,repeat,days}})=>{
 const pool=Ecosystems.create(seed,regime,cost,repeat)
 for(let day=1;day<=days;day++){
  const groups=Ecosystems.advance(pool,day*100)
  postMessage({day,groups})
 }
}
