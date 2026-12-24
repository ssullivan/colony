const {pond,step,setPredation}=require('./pond')
const {run,modes}=require('./trials')
const assert=require('node:assert/strict')
for(const seed of ['delta','fern','sand']){
 const p=pond(seed,true,'mixed')
 const results=[0,0]
 for(const c of p.cells.filter(c=>c.deep)){
  for(const j of [0,1]){
   const r=run(c.brain,modes.at(-1)[1],{moving:true,deep:j?c.deep:null})
   results[j]+=r.hits
  }
 }
 console.log(seed,'orbit hits / 324, v6 vs deep',results)
 if(seed==='fern')setPredation(p,true)
 let peak=0
 for(let j=1;j<=3000;j++){
  step(p)
  if(j%500===0){
   const deep=p.cells.filter(c=>c.deep)
   peak=Math.max(peak,JSON.stringify(p).length)
   console.log('Day',j/100,'v6',p.cells.length-deep.length,'deep',deep.length,'layers',Array.from(new Set(deep.map(c=>c.deep.layers.length))))
  }
 }
 console.log('peak save',peak)
 assert(p.cells.every(c=>Number.isFinite(c.e+c.x+c.y)))
}
