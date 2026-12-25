'use strict'
process.env.COLONY_WIDTH='1440'
const E=require('./expanse-check.cjs'),T=require('./passage'),L=require('./liquid'),H=require('./hydro')
const F=require('./food-web'),assert=require('node:assert/strict'),fs=require('node:fs')
const timings=[]
function sea(seed){
 const w=E.start('long',true,seed,'fork','tracks')
 H.optic.enable(w,'split')
 require('./ledges').enableBank(w);require('./wayfinding').enable(w,'skin')
 require('./grazing').enable(w,'recall')
 return w
}
// Alternate order on identical starts. The populations can diverge.
function benchmark(){
 const a=sea('sound'),b=L.enable(sea('sound'))
 const results=[[],[]]
 for(let t=0;t<360;t++){
  for(const i of t%2?[0,1]:[1,0]){
   const w=i?b:a,start=performance.now()
   T.advance(w)
   if(t>=60)results[i].push(performance.now()-start)
  }
 }
 for(const [j,v] of results.entries()){
  v.sort((a,b)=>a-b)
  console.log(j?'3D sea':'Analytic currents','median and p95 tick in ms',v[150],v[285])
 }
}
if(process.argv.includes('--bench'))benchmark()
function run(seed){
 const w=L.enable(sea(seed))
 const r={seed,peak:0,checks:0,before:0,after:0,error:0,active:0}
 const prev=w.basins.map(()=>0)
 for(let t=1;t<=600;t++){
  const start=performance.now()
  T.advance(w)
  if(t>60)timings.push(performance.now()-start)
  for(const [j,p] of w.basins.entries()){
   const {steps,v,residual}=p.liquid
   if(steps===prev[j])continue
   prev[j]=steps;r.checks++
   r.before+=residual.before;r.after+=residual.after
   for(const field of v)for(let i=0;i<field.length;i++)r.peak=Math.max(r.peak,Math.abs(field[i]))
  }
  if(t%40===0){
   E.check(w)
   for(const p of w.basins){
    r.error=Math.max(r.error,Math.abs(F.audit(p).error))
    assert(p.sea.algae.every(x=>x>=0)&&p.sea.debris.every(x=>x>=0)&&p.sea.nutrients.every(x=>x>=0))
   }
  }
 }
 r.active=E.check(w).length
 assert(r.after<r.before&&r.peak<5&&r.error<1e-5)
 return r
}
const rows=process.argv.includes('--run')?['tidal-pool','narrows','estuary'].map(run):require('./liquid-seas.json')
console.table(rows)
if(timings.length){
 timings.sort((a,b)=>a-b)
 console.log('five basins median tick and p95 ms',timings[810],timings[1539])
 fs.writeFileSync('liquid-seas.json',JSON.stringify(rows,null,1)+'\n')
}
