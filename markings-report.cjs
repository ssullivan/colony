'use strict'
// Equal weight per sea. Report approximate paired 95% t intervals,
// separately from pooled event counts (descriptive only).
const assert=require('node:assert/strict')
const pilot=require('./recognition-habitat.json'),data=require('./markings-results.json')
const {seeds,arms}=require('./markings-study.cjs')
const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0)
const avg=(a,f)=>sum(a,f)/a.length
const fmt=x=>x.toFixed(4)
const metrics={known:r=>r.known,stings:r=>r.stings/r.n,direct:r=>10*(r.visits-2*r.stings)/r.n,
 alive:r=>100*r.alive/r.n,energy:r=>r.energy/r.n,births:r=>r.births/r.n}
function pair(rows,a,b,tests=metrics){
 const arm=r=>r.arm??r.mode
 const left=rows.filter(r=>arm(r)===a)
 const right=left.map(r=>rows.find(q=>q.seed===r.seed&&arm(q)===b))
 console.log(a,'minus',b)
 for(const [name,f] of Object.entries(tests)){
  const d=left.map((r,i)=>f(r)-f(right[i])),n=d.length
  const mean=avg(d,x=>x),width=(n===8?2.365:2.131)*Math.sqrt(avg(d,x=>(x-mean)**2)/(n-1))
  console.log(name,fmt(mean),'[',fmt(mean-width),fmt(mean+width),']',d.filter(x=>x>0).length,'positive')
 }
}
assert.equal(data.length,seeds.length*arms.length)
for(const seed of seeds)for(const arm of arms){
 const r=data.find(r=>r.seed===seed&&r.arm===arm)
 assert(r&&r.n===93&&r.ticks===900&&r.rated<=r.known&&r.known<=r.seen)
}
pair(pilot,'gardens','original',{known:metrics.known})
for(const arm of arms){
 const rows=data.filter(r=>r.arm===arm)
 const total=k=>sum(rows,r=>r[k])
 console.log(arm,Object.fromEntries(['seen','known','checked','hits','weighted','rated','flips'].map(k=>[k,total(k)])))
 console.log('Mean',Object.fromEntries(Object.entries(metrics).map(([k,f])=>[k,fmt(avg(rows,f))])))
 if(total('rated'))console.log('Matched MSE, pattern / pool / prior',...['loss','pool','prior'].map(k=>fmt(total(k)/total('rated'))))
}
pair(data,'record','scattered')
pair(data,'faces','record')
pair(data,'faces','pooled')
const replay=require('./markings-decisions.json')
assert.equal(replay.length,seeds.length)
for(const seed of seeds){
 const r=replay.find(r=>r.seed===seed)
 assert(r&&r.decisions.length<=r.eligible&&r.eligible<=(r.weighted??0))
 for(const d of r.decisions){
  assert(d.t>d.at&&d.t<=d.at+120&&d.live!==d.undo&&d.gain!==1)
  assert(d.withLesson.some((x,i)=>Math.abs(x-d.without[i])>1e-6))
 }
}
console.log('All grazers, one observation at a time')
for(const k of ['seen','ambiguous','weighted','eligible','probes'])console.log(k,sum(replay,r=>r[k]??0))
console.log('Different target and motor command',sum(replay,r=>r.decisions.length))
