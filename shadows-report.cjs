'use strict'
const assert=require('node:assert/strict')
const data=require('./shadows-results.json'),tank=require('./shadow-control.json')
const {seeds,arms,models}=require('./shadows-study.cjs')
const rows=arm=>seeds.map(seed=>{
 const [r,...duplicates]=data.filter(r=>r.arm===arm&&r.seed===seed)
 assert(r&&r.n===93&&r.ticks===360&&!duplicates.length)
 return r
})
const watch=rows('watch')
const sum=xs=>xs.reduce((s,x)=>s+x,0)
const count=(rows,k)=>sum(rows.map(r=>r[k]))
function estimate(xs){
 assert.equal(xs.length,12)
 const avg=sum(xs)/xs.length
 const half=2.201*Math.sqrt(sum(xs.map(x=>(x-avg)**2))/11/12)
 assert(Number.isFinite(half))
 return [avg,avg-half,avg+half].map(x=>x.toFixed(6)).join(' ')
}
function table(rows,measures,other){
 for(const [k,f] of Object.entries(measures))
  console.log(k,estimate(rows.map((r,i)=>f(r)-(other?f(other[i]):0))))
}
for(const k of ['n','issued','completed','compared','positive','visible','resolved','known','eligible','pairs'])
 console.log(k,count(watch,k))
const metrics={
 rank:(r,s)=>s.wins/r.eligible,error:(r,s)=>s.loss/r.compared,repeat:(r,s)=>s.known/r.known,
 alarm:(r,s)=>s.alarm/r.positive,quiet:(r,s)=>s.quiet/(r.compared-r.positive),
 hit:(r,s)=>s.hit/r.positive,falseAlarm:(r,s)=>s.falseAlarm/(r.compared-r.positive)
}
for(const [a,b] of [...models.map(k=>[k]),['motion','native'],['motion','size'],['learn','motion'],['learn','shift']]){
 console.log(a,b?'- '+b:'')
 for(const [k,f] of Object.entries(metrics)){
  if(a==='presence'&&k!=='rank')continue
  console.log(k,estimate(watch.map(r=>f(r,r.scores[a])-(b?f(r,r.scores[b]):0))))
 }
}
const life={alive:r=>r.alive/r.n,strokes:r=>r.strokes/r.n,energy:r=>r.energy/r.n,
 alarmTicks:r=>r.alarmed/r.n,exposure:r=>r.exposure/r.n,kills:r=>r.kills}
for(const [a,b] of [...arms.map(k=>[k]),['motion','watch'],['learn','watch'],['learn','motion'],['learn','shift']]){
 console.log(a,b?'- '+b:'')
 table(rows(a),life,b&&rows(b))
}
for(const fixed of [true,false]){
 const group=tank.filter(r=>r.fixed===fixed)
 console.log('fixed',fixed)
 for(const k of ['n','same','separate','backward','robust','swapped','bothWays','erased','fast'])console.log(k,count(group,k))
 for(let i=0;i<6;i++){
  const g=group.map(r=>r.groups[i])
  console.log(i,count(g,'n'),count(g,'overlap'),count(g,'errors'),count(g,'lateErrors'))
 }
}
