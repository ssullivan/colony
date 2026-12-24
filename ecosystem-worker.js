'use strict'
importScripts(...['habitat','cortex','plasticity','cognition','changing','neurons','pond','ecosystems'].map(s=>s+'.js?v=12'))
onmessage=({data:{seed,regime,cost,repeat,days,variants}})=>{
 const pool=Ecosystems.create(seed,regime,cost,repeat,variants)
 for(let day=1;day<=days;day++){
  const groups=Ecosystems.advance(pool,day*100)
  postMessage({day,groups})
 }
}
