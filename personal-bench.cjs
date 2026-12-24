'use strict'
// Warm both worlds and alternate execution order. Measure the complete
// environment plus cognition. No rendering, disk I/O or browser UI.
const {create}=require('./personal-study.cjs'),T=require('./passage')
const assert=require('node:assert/strict')
const w=create('delta')
const strip=v=>JSON.stringify(v,(key,x)=>key==='personal'?undefined:x)
const old=JSON.parse(strip(w))
const times=[[],[]]
function step(i,t){
 const start=performance.now()
 T.advance(i?w:old)
 if(t>=60)times[i].push(performance.now()-start)
}
for(let t=0;t<240;t++){
 step(t%2,t);step(1-t%2,t)
}
assert(strip(w)===strip(old))
const count=w.basins.reduce((n,p)=>n+p.cells.length,0)
for(const [i,values] of times.entries()){
 values.sort((a,b)=>a-b)
 const pct=x=>+values[Math.ceil(x*values.length)-1].toFixed(2)
 console.log(i?'Personal forecasts':'Previous steering',values.length,'ticks · median',pct(.5),'ms · p95',pct(.95),'ms')
}
console.log('Residents',count,'extra JSON bytes per fish',Math.round((Buffer.byteLength(JSON.stringify(w))-Buffer.byteLength(strip(w)))/count))
