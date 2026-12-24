'use strict'
importScripts(...['habitat','cortex','plasticity','adaptation','regions','column','cognition','changing','neurons','pond','observatory'].map(s=>s+'.js?v=15'))
onmessage=({data:{seed,control,architecture,habitat,days}})=>{
 const pair=Observatory.create(seed,control,architecture,habitat)
 for(let day=1;day<=days;day++)postMessage({day,scores:Observatory.advance(pair,day*100)})
}
