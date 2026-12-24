'use strict'
const assert=require('node:assert/strict')
const {seeds,arms,models}=require('./safety-study.cjs')
const data=require('./safety-results.json'),tank=require('./safety-control.json')
const sum=xs=>xs.reduce((s,x)=>s+x,0),count=(rs,k)=>sum(rs.map(r=>r[k]))
function rows(arm){
 return seeds.map(seed=>{
  const [r,...extra]=data.filter(r=>r.seed===seed&&r.arm===arm)
  assert(r&&r.n===93&&r.ticks===400&&!extra.length)
  return r
 })
}
assert.equal(data.length,arms.length*seeds.length)
assert.deepEqual(tank.map(r=>r.seed),seeds)
const watch=rows('observe')
function estimate(xs){
 assert.equal(xs.length,12)
 const mean=sum(xs)/xs.length
 const half=2.201*Math.sqrt(sum(xs.map(x=>(x-mean)**2))/11/12)
 assert(Number.isFinite(half))
 return [mean,mean-half,mean+half].map(v=>v.toFixed(6)).join(' ')
}
for(const k of ['issued','samples','learnedQuiet','different','revived'])console.log(k,count(watch,k))
for(const key of ['all','seen','repeat','switched','afterAlarm']){
 const samples=watch.map(r=>r[key])
 console.log(key,count(samples,'n'),count(samples,'alarms'))
 const metrics={error:(r,k)=>r[k].loss/r.n,hit:(r,k)=>r[k].hit/r.alarms,false:(r,k)=>r[k].false/(r.n-r.alarms)}
 for(const [k,b] of [...models.map(k=>[k]),['paired','learn'],['paired','pooled'],['paired','renew'],['paired','pairedInvert'],['renew','invert']]){
  const label=b?k+' - '+b:k
  if(key==='all'){
   for(const [m,f] of Object.entries(metrics))
    console.log(label,m,estimate(samples.map(r=>f(r,k)-(b?f(r,b):0))))
  }else if(!b)console.log(label,'totals',...['loss','hit','false'].map(m=>count(samples.map(r=>r[k]),m)))
 }
}
for(const [a,b] of [...arms.map(k=>[k]),['paired','learn'],['paired','observe'],['paired','renew'],['paired','pooled']]){
 const population=rows(a),other=b&&rows(b)
 for(const k of ['alive','energy','strokes','hunts','exposure'])
  console.log(b?a+' - '+b:a,k,estimate(population.map((r,i)=>(r[k]-(b?other[i][k]:0))/(k==='hunts'?1:r.n))))
}
for(const k of Object.keys(tank[0].estimates)){
 const groups=tank.map(r=>r.estimates[k]),base=groups.map(e=>e.all)
 console.log(k,...['first','second','split','bothQuiet'].map(key=>count(base,key)),count(groups.map(e=>e.reverse),'split'),
  ...[0,1,2,3].map(i=>{
   const rs=groups.map(e=>e.groups[i])
   return count(rs,'split')+'/'+count(rs,'n')
  }))
}
