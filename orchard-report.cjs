'use strict'
const assert=require('node:assert/strict')
const {seeds,modes}=require('./orchard-study.cjs')
const {ticks,rows}=require('./orchard-results.json')
assert.equal(ticks,600)
assert.equal(rows.length,seeds.length*modes.length)
for(const r of rows){
 assert.equal(r.n,94)
 assert.equal(r.eaten+r.shed+r.remaining,r.grown)
 assert(r.eaten>=r.buds&&r.buds>=r.returns&&r.returns>=r.roundTrips)
 assert(r.passed>=2*r.roundTrips)
 assert(Math.abs(r.swallowed-r.absorbed-r.gut)<1e-6)
 if(r.mode==='quiet'||r.mode==='scent')assert.equal(r.homing,0)
 if(r.mode==='quiet')assert.equal(r.guided,0)
}
const sum=a=>a.reduce((n,v)=>n+v,0)
const round=x=>+x.toFixed(3)
function interval(d){
 const n=d.length,m=sum(d)/n
 assert.equal(n,8)
 const e=2.365*Math.sqrt(sum(d.map(v=>(v-m)**2))/(n*(n-1)))
 return [m,m-e,m+e].map(round)
}
const metrics={buds:r=>r.buds,passed:r=>r.passed,returns:r=>r.returns,roundTrips:r=>r.roundTrips,
 recalls:r=>r.recallsFish,homing:r=>r.homingFish,alive:r=>100*r.alive/r.n,
 net:r=>r.net/r.n,retained:r=>r.retained/r.n,bad:r=>r.bad/r.n,distress:r=>100*r.distress/r.lived}
const ref={}
for(const mode of modes){
 const group=seeds.map(seed=>rows.find(r=>r.mode===mode&&r.seed===seed))
 console.log(mode,'totals',Object.fromEntries(['passed','buds','returns','roundTrips','recallsFish','homingFish','alive'].map(k=>[k,sum(group.map(r=>r[k]))])))
 const diff={}
 for(const [name,f] of Object.entries(metrics)){
  const vals=group.map(f)
  assert(vals.every(Number.isFinite))
  if(!ref[name])ref[name]=vals
  else diff[name]=interval(vals.map((v,i)=>ref[name][i]-v))
 }
 if(mode!==modes[0])console.log('return minus '+mode,diff)
}
