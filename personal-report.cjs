'use strict'
const assert=require('node:assert/strict')
const pilot=process.argv.includes('--pilot')
const study=require('./personal-study.cjs'),D=require('./personal')
const {ticks}=study,seeds=pilot?study.seeds:study.fresh
const watch=pilot?require('./personal-results.json'):require('./personal-fresh.json')
const live=process.argv.includes('--watch')?[]:pilot?require('./personal-live.json'):require('./personal-fresh-live.json')
const sum=a=>a.reduce((x,y)=>x+y,0)
const mean=a=>sum(a)/a.length
const round=x=>+x.toFixed(6)
const measures=pilot?['hold','trend','value']:['hold','trend','anchor','value']
console.log('Errors in order',measures)
const models=['watch','plan','shuffle']
assert.deepEqual(watch.map(r=>r.seed),seeds)
if(live.length)assert.equal(live.length,2*seeds.length)
for(const r of watch.concat(live)){
 assert.equal(r.issued,r.observed+r.slept+r.lost+r.pending+r.cleared)
 assert.equal(r.all.n,r.observed)
 assert(r.lived<=ticks*(108+r.births))
 assert(r.all.hit>=r.choices.hit&&r.choices.hit>=r.missed.hit)
 assert.equal(r.choices.stopped,r.missed.n)
}
for(const k of ['issued','observed','slept','lost','pending','interrupted','n'])console.log(k,sum(watch.map(r=>r[k])))
for(const key of ['all','choices','missed']){
 const g=watch.map(r=>r[key])
 console.log(key,sum(g.map(v=>v.n)),'alarms',sum(g.map(v=>v.hit)),'skin',sum(g.map(v=>v.hurt)))
 console.log('MSE',measures.map(k=>round(mean(g.map(v=>mean(v[k])/v.n)))))
 if(key==='all'){
  D.labels.forEach((name,i)=>console.log(name,measures.map(k=>round(mean(g.map(v=>v[k][i]/v.n))))))
  for(const [event,k] of [['hit','risk'],['hurt','pain']])console.log(event,[0,1].map(i=>round(mean(g.map(v=>v[k][i]/v[event])))))
 }
 console.log('Better than hold / trend',g.filter(s=>sum(s.value)<sum(s.hold)).length,g.filter(s=>sum(s.value)<sum(s.trend)).length)
}
console.log('Gut signal', ['prior','value'].map(k=>round(mean(watch.map(v=>v[k]/v.n)))))
const cases=watch.flatMap(r=>r.candidates)
const complete=cases.filter(r=>r.forks.every(f=>f.y&&!f.lost))
const clean=complete.filter(r=>r.forks.every(f=>!f.stop))
const arms=cases.flatMap(r=>r.forks)
console.log('Forks',cases.length,arms.length,'lost',arms.filter(f=>f.lost).length,'interrupted',arms.filter(f=>f.stop).length,'incomplete',arms.filter(f=>!f.y).length)
for(const rows of [complete,clean]){
 const gaps=rows.map(r=>r.forks[r.best].cost-r.forks[r.base].cost)
 const regret=k=>mean(rows.map(r=>r.forks[r[k]].cost-Math.min(...r.forks.map(f=>f.cost))))
 console.log('All observed',rows.length,'wins / ties / losses',gaps.filter(x=>x<0).length,gaps.filter(x=>x===0).length,gaps.filter(x=>x>0).length,
  'regret original / personal',round(regret('base')),round(regret('best')))
}
if(live.length){
 const groups=models.map(mode=>seeds.map(seed=>watch.concat(live).find(r=>r.seed===seed&&r.mode===mode)))
 console.log(models)
 for(const [k,f] of Object.entries({alive:r=>r.alive,hunters:r=>r.hunters,births:r=>r.births,
  opportunities:r=>r.recommended,bites:r=>r.bites,harmful:r=>r.aversive,distress:r=>r.distress/r.lived,skin:r=>r.skin/r.lived,
  absorbed:r=>r.energy/r.lived})){
  const g=groups.map(v=>v.map(f))
  console.log(k,g.map(x=>round(mean(x))),'plan > baseline',g[1].filter((v,i)=>v>g[0][i]).length)
 }
}
// Use a whole sea as the resampling unit, preserving the paired errors.
function interval(v){
 let state=0x41a721
 const draw=()=>v[Math.floor(v.length*((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296))]
 const means=Array.from({length:10000},()=>mean(v.map(draw))).sort((a,b)=>a-b)
 return [mean(v),means[249],means[9749]].map(round)
}
for(const key of measures.slice(0,-1)){
 const improvement=watch.map(r=>(mean(r.all[key])-mean(r.all.value))/r.all.n)
 console.log('MSE reduction vs',key,interval(improvement),improvement.filter(v=>v>0).length)
}
console.log('Gut MSE reduction',interval(watch.map(r=>(r.prior-r.value)/r.n)))
const paired=watch.map(r=>r.candidates.filter(c=>c.forks.every(f=>f.y&&!f.lost)))
if(paired.every(a=>a.length))console.log('Regret reduction',interval(paired.map(g=>mean(g.map(r=>r.forks[r.base].cost-r.forks[r.best].cost)))))
const ties=complete.filter(r=>r.forks[r.base].cost===r.forks[r.best].cost)
console.log('Ties differing in pressure',ties.filter(r=>r.forks[r.base].y[6]!==r.forks[r.best].y[6]).length)
if(live.length)for(const k of ['alive','births','aversive','energy']){
 console.log('Plan minus watch',k,interval(watch.map(r=>live.find(x=>x.seed===r.seed&&x.mode==='plan')[k]-r[k])))
}
