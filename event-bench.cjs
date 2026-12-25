'use strict'
// Wall time includes the whole Combined sea. Alternate measurement
// order to spread warmup and contention across matching swims.
process.env.COLONY_WIDTH='1440'
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict')
const E=require('./event-brain'),P=require('./passage'),F=require('./expanse-check.cjs')
const w=F.start('small',true,'event-bench',true,'tracks')
require('./pursuit').enable(w,'blend')
require('./experiments/live-sparse/memory').enable(w,2048)
require('./hydro').optic.enable(w,'split')
require('./living-reef').enable(w)
require('./hunter-learning').enable(w)
require('./liquid').enable(w)
const modes=['off','shadow','guide'],worlds=modes.map(()=>structuredClone(w))
assert.equal(w.basins.flatMap(p=>p.cells).length,63)
for(let i=1;i<3;i++)E.enable(worlds[i],modes[i])
const times=[[],[],[]]
const ticks=+process.argv[2]||240
for(let t=0;t<ticks;t++){
 for(let j=0;j<3;j++){
  const i=(j+t)%3,now=performance.now()
  P.advance(worlds[i])
  if(t>=24)times[i].push(performance.now()-now)
 }
}
const sum=(a,f)=>a.reduce((v,x)=>v+f(x),0)
for(const [i,v] of worlds.entries()){
 const cells=v.basins.flatMap(p=>p.cells)
 const brains=cells.map(c=>c.events92).filter(Boolean),n=sum(brains,m=>m.n)
 const row={mode:modes[i],ticks,alive:cells.length,msPerTick:sum(times[i],x=>x)/times[i].length,
  median:times[i].sort((a,b)=>a-b)[times[i].length>>1],changes:sum(v.basins,p=>p.events92?.changes||0),
  lessons:n,model:n?sum(brains,m=>m.loss)/n:null,persistence:n?sum(brains,m=>m.naive)/n:null}
 if(n)assert(Number.isFinite(row.model))
 console.log(JSON.stringify(row))
}
