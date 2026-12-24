'use strict'
importScripts(...['habitat','cortex','plasticity','cognition','adaptation','regions','changing','neurons','pond','observatory'].map(s=>s+'.js?v=14'))
onmessage=({data:{seed,control,architecture,days}})=>{
 const pair=Observatory.create(seed,control,architecture)
 for(let day=1;day<=days;day++)postMessage({day,scores:Observatory.advance(pair,day*100)})
}
