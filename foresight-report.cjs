'use strict'
// Report observation-weighted errors and equally weighted paired seed
// differences separately. The 95% t intervals are descriptive.
const assert=require('node:assert/strict')
const {seeds,policies}=require('./foresight-study.cjs')
const {horizons,senses}=require('./imagination')
const decisions=require('./foresight-forks.json')
const sum=(xs,f=x=>x)=>xs.reduce((n,x)=>n+f(x),0)
function paired(xs){
 const n=xs.length,m=sum(xs)/n
 const se=Math.sqrt(sum(xs,x=>(x-m)**2)/(n*(n-1)))
 assert.equal(n,12)
 return [m,m-2.201*se,m+2.201*se].map(x=>+x.toFixed(6)).join(' ')+' ('+xs.filter(x=>x>0).length+' positive)'
}
assert.equal(decisions.length,24)
for(const seed of seeds)assert.equal(decisions.filter(r=>r.seed===seed).length,2)
const available=decisions.filter(r=>!r.missing)
for(const r of available){
 const [a,b]=r.branches
 assert(a.arm===r.blend.rawBest&&b.arm===r.chosen&&b.arm===r.best&&a.arm!==b.arm&&!r.explore)
 assert.deepEqual(a.path[0],b.path[0])
}
const pairs=available.filter(r=>r.branches.every(b=>b.status==='complete'&&!b.died&&b.path.length===121))
const diff=r=>r.branches[1].cost-r.branches[0].cost
console.log('Requested, found, complete, calibrated lower, higher, equal, mean difference',decisions.length,available.length,pairs.length,pairs.filter(r=>diff(r)<0).length,pairs.filter(r=>diff(r)>0).length,pairs.filter(r=>diff(r)===0).length,sum(pairs,diff)/pairs.length)
for(const j of [0,1]){
 const branches=available.map(r=>r.branches[j])
 console.log(j?'adjusted':'original','died',branches.filter(b=>b.died).length,'interrupted',branches.filter(b=>b.stop).length)
}
if(process.argv.includes('--forks'))process.exit()
const runs=require('./foresight-results.json')
assert.equal(runs.length,seeds.length*policies.length)
function group(mode){
 return seeds.map(seed=>{
  const rows=runs.filter(r=>r.mode===mode&&r.seed===seed)
  assert.equal(rows.length,1)
  return rows[0]
 })
}
for(const mode of policies){
 const rows=group(mode),total=k=>sum(rows,r=>r[k])
 console.log(mode,'alive births deaths hunters sweeps distress%',['alive','births','deaths','hunters','sweeps'].map(total),100*total('distress')/total('ticks'))
 console.log('MSE / persistence',horizons.map((_,h)=>['error','hold'].map(k=>(sum(rows,r=>r[k][h])/sum(rows,r=>r.scored[h])).toFixed(6)).join('/')))
}
const rows=group('replay')
console.log('choices changed replays',['choices','changed','replays'].map(k=>sum(rows,r=>r[k])))
for(const alt of ['full','near','blend']){
 const base=group(alt)
 for(const k of ['alive','births','distress']){
  const metric=r=>k==='distress'?100*r.distress/r.ticks:r[k]
  console.log('replay minus',alt,k,paired(rows.map((r,i)=>metric(r)-metric(base[i]))))
 }
}
for(const [h,t] of horizons.entries()){
 const all=rows.map(r=>r.scores[h]),n=sum(all,r=>r.n)
 const metric=(k,i)=>sum(all,r=>i==null?sum(r[k])/5:r[k][i])/n
 for(const r of rows){
  assert.equal(r.scores[h].n,r.scored[h])
  assert(Math.abs(sum(r.scores[h].used)/5-r.error[h])<1e-6)
 }
 console.log(t,'labels',n,'trusted',sum(all,r=>r.trusted)/n,'used minus hold',paired(all.map(r=>(sum(r.used)-sum(r.hold))/(5*r.n))))
 console.log('sense hold raw trend adjusted motor_weight trend_weight')
 for(const [i,name] of [...senses,'average'].entries()){
  console.log(name,['hold','raw','trend','used','direct','slope'].map(k=>metric(k,i===5?null:i).toFixed(6)).join(' '))
 }
 for(const [j,key] of ['tide','chemistry','passage'].entries()){
  console.log(key,'n hold raw adjusted',...[0,1].map(i=>{
   const z=rows.map(r=>r.shifts[j][i][h]),count=sum(z,r=>r.n)
   return [count,...['hold','raw','used'].map(k=>count?(sum(z,r=>r[k])/count).toFixed(6):'—')].join(' ')
  }))
 }
}
