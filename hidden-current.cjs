'use strict'
// Novel bodies and intermediate changes. The assisted swimmer's fins
// change at the same instant as the current. Vision stays at baseline.
const R=require('./body-current'),fs=require('node:fs'),assert=require('node:assert/strict')
const {paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'masked-water-'+i)
function run(seed){
 const p=R.lane(seed)
 return {seed,trials:[.8,1.2].flatMap(factor=>p.cells.map((_,i)=>{
  const request=i%2 ? .68:.36
  const {maxDelta,frames,rows:[normal,mixed]}=R.run(p,i,1,request,factor)
  const flow=frames.at(-1).flow
  const scores=Object.fromEntries(R.modes.map(k=>{
   const a=normal[k],b=mixed[k]
   return [k,{body:b.body/a.body,drift:b.drift,adjust:b.applied-a.applied,
    mixedError:Math.abs(b.prediction-b.actual-flow)/b.target,transferError:b.error}]
  }))
  return {maxDelta,factor,request,flow,scores}
 }))}
}
const fresh=process.argv[2]==='--run',data=fresh?seeds.map(run):require('./hidden-current.json')
assert.equal(data.length,seeds.length)
for(const [i,r] of data.entries()){
 assert.equal(r.seed,seeds[i]);assert.equal(r.trials.length,16)
 for(const [j,t] of r.trials.entries()){
  assert.equal(t.factor,j<8 ? .8:1.2)
  assert(t.maxDelta<1e-9&&t.flow*(1-t.factor)>0)
  assert.equal(t.scores.learn.adjust,0)
  assert.equal(t.scores.freeze.adjust,0)
  for(const k of R.modes)assert(Object.values(t.scores[k]).every(Number.isFinite))
 }
}
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
for(const factor of [.8,1.2]){
 const vals=(k,f)=>data.map(r=>mean(r.trials.filter(t=>t.factor===factor).map(t=>f(t.scores[k],t))))
 for(const k of R.modes)console.log(factor,k,'ratio, signed drift, changed correctly, local prediction error, new water error',
  [r=>r.body,r=>r.drift,r=>+(r.adjust*(1-factor)>0),r=>r.mixedError,r=>r.transferError].map(f=>+mean(vals(k,f)).toFixed(4)))
 console.log('paired transfer error',paired(...['split','learn'].map(k=>vals(k,r=>r.transferError))))
}
if(fresh)fs.writeFileSync('hidden-current.json',JSON.stringify(data)+'\n')
