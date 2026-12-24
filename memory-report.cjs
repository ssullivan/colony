'use strict'
const assert=require('node:assert/strict')
const mean=a=>a.reduce((v,x)=>v+x,0)/a.length
const round=x=>+x.toFixed(5)
function paired(seeds,rows,modes,metrics){
 assert.equal(seeds.length*modes.length,rows.length)
 const groups=modes.map(mode=>seeds.map(seed=>rows.find(r=>r.seed===seed&&r.mode===mode)))
 console.log(modes)
 for(const [k,f] of Object.entries(metrics)){
  const results=groups.map(g=>g.map(f))
  assert(results.flat().every(Number.isFinite))
  console.log(k,results.map(r=>round(mean(r))),'second > first',results[1].filter((v,i)=>v>results[0][i]).length)
 }
}
const twins=require('./twins-results.json')
assert.deepEqual(twins.map(s=>s.seed),require('./twins-study.cjs').seeds)
for(const k of Object.keys(require('./twins').cuts)){
 const rows=twins.flatMap(t=>t.rows.map(r=>r[k]))
 assert.equal(rows.length,96)
 console.log(k,...['a','b','effect','counter'].map(q=>round(mean(rows.map(r=>r[q])))))
}
const g=require('./grounds-study.cjs'),grounds=require('./grounds-results.json')
for(const r of grounds){
 assert.equal(r.patch.caught,r.patch.released+r.patch.pending)
 assert(r.patch.returns<=r.patch.eaten&&r.patch.eaten<=r.patch.released)
 assert.equal(r.founders.n,93)
}
paired(g.seeds,grounds,g.modes,{release:r=>r.patch.released,return:r=>r.patch.returns,
 twice:r=>100*r.founders.twice/93,clean:r=>r.founders.clean/93,harm:r=>r.founders.harm/93,
 contacts:r=>r.founders.contacts/93,alive:r=>100*r.founders.alive/93,hunters:r=>r.hunters,
 reuse:r=>1000*r.founders.reuse/r.founders.lived,net:r=>r.founders.net/93})
const w=require('./warning-study.cjs')
paired(w.seeds,require('./warning-results.json'),w.modes,{hits:r=>1000*r.hits/r.ticks,rapid:r=>1000*r.rapid/r.ticks,
 late:r=>1000*r.late/r.ticks,alive:r=>100*r.alive/r.n,travel:r=>r.travel/r.ticks,
 still:r=>100*r.still/r.ticks,students:r=>r.students})
const E=require('./experts-study.cjs')
for(const [seeds,rows] of [[E.seeds,require('./experts-results.json')],[E.fresh,require('./scale-results.json')]]){
 assert.deepEqual(rows.map(r=>r.seed),seeds)
 console.log(seeds[0],E.modes)
 for(const k of ['all','near','open','hit']){
  const g=rows.map(r=>r[k])
  const losses=g[0].loss.map((_,i)=>round(mean(g.map(r=>r.loss[i]/r.ticks))*1e6))
  assert(losses.every(Number.isFinite))
  console.log(k,g.reduce((n,r)=>n+r.ticks,0),losses)
 }
}
const fair=require('./matched-results.json'),M=require('./matched-experts.cjs')
assert.deepEqual(fair.map(r=>r.seed),M.seeds)
console.log('Matched calibration',M.modes)
for(const k of ['loss','impact']){
 const n=k==='loss'?'n':'hits'
 console.log(k,fair.reduce((sum,r)=>sum+r[n],0),M.modes.map((_,i)=>round(mean(fair.map(r=>r[k][i]/r[n]))*1e6)))
}
