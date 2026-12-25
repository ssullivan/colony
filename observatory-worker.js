'use strict'
importScripts(...['tank-width','habitat','cortex','plasticity','adaptation','regions','column','cognition','changing','neurons','arms','pond','observatory'].map(s=>s+'.js?v=70'))
onmessage=({data:{seed,control,architecture,habitat,days}})=>{
 const pair=Observatory.create(seed,control,architecture,habitat)
 for(let day=1;day<=days;day++)postMessage({day,scores:Observatory.advance(pair,day*100)})
}
