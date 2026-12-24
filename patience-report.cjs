'use strict'
const assert=require('node:assert/strict')
const data=require('./patience-results.json'),{seeds,arms}=require('./patience-study.cjs')
const groups=Object.fromEntries(arms.map(k=>[k,seeds.map(seed=>data.find(r=>r.seed===seed&&r.arm===k))]))
const sum=(rows,f)=>rows.reduce((s,r)=>s+f(r),0)
const mean=(rows,f)=>sum(rows,f)/rows.length
const fmt=x=>x.toFixed(5)
function paired(d){
 assert.equal(d.length,16)
 const avg=mean(d,x=>x),half=2.131*Math.sqrt(mean(d,x=>(x-avg)**2)/(d.length-1))
 return [avg,avg-half,avg+half].map(fmt).join(' ')
}
const metrics={direct:r=>r.direct/r.n,stings:r=>r.stings/r.n,fullStings:r=>r.fullStings/r.n,
 alive:r=>100*r.alive/r.n,exposure:r=>r.ache/r.n,reserves:r=>r.reserves/r.n,births:r=>r.births/r.n,
 loss:r=>r.loss/r.choices,tests:r=>r.tests/r.n,meals:r=>(r.visits-r.taps-r.fullStings)/r.n}
assert.equal(data.length,seeds.length*arms.length)
for(const [arm,rows] of Object.entries(groups)){
 for(const [i,r] of rows.entries()){
  assert(r.n===93&&r.choices>0&&r.choices>=r.changed&&r.tests<=r.choices&&r.tests<=r.taps)
  assert.equal(r.founderGene,groups.direct[i].founderGene)
  assert.equal(r.quiet,r.taps-r.tapStings)
  assert.equal(r.switchTest+r.switchEat,r.changed)
  assert.equal(r.direct,10*(r.visits-r.taps-2*r.fullStings)-r.taps)
  assert(r.same+r.rival<=r.quiet&&r.repeat<=r.tapStings)
  if(arm==='direct')assert(!r.tests)
  if(arm==='test')assert.equal(r.tests,r.choices)
  if(arm==='innate'){assert(!r.changed);assert.equal(r.loss,r.baseline)}
 }
 const total=k=>sum(rows,r=>r[k])
 console.log(arm,Object.entries(metrics).map(([k,f])=>k+' '+fmt(mean(rows,f))).join(' · '))
 console.log(['visits','taps','tapStings','quiet','same','rival','repeat','won','lost','choices','tests','changed','switchTest','switchEat','waits'].map(k=>k+' '+total(k)).join(' '))
 console.log('founder gene',fmt(total('founderGene')/total('n')),'children',fmt(total('childGene')/total('births')))
 console.log('error minus fixed 0.4 on same choices',paired(rows.map(r=>(r.loss-r.baseline)/r.choices)))
}
for(const arm of arms.filter(k=>k!=='learn')){
 console.log('Learning minus',arm,'paired mean and 95% interval')
 for(const [k,f] of Object.entries(metrics)){
  const changes=groups.learn.map((r,i)=>f(r)-f(groups[arm][i]))
  console.log(k,paired(changes),'positive',changes.filter(v=>v>0).length)
 }
}
