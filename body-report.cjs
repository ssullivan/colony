'use strict'
const assert=require('node:assert/strict')
const sum=a=>a.reduce((x,y)=>x+y,0)
const mean=a=>sum(a)/a.length
const round=x=>+x.toFixed(2)
// Equal weight per initial world. Within each draw the same seed supplies
// both values. Small pilot samples are reported descriptively.
function interval(series){
 let n=0x13477653
 const sample=()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296)
 const means=Array.from({length:10000},()=>mean(series.map(()=>series[Math.floor(series.length*sample())]))).sort((a,b)=>a-b)
 return [mean(series),means[249],means[9749]].map(round)
}
const measures={twice:f=>100*f.twice/f.n,reuse:f=>1000*f.reuse/f.lived,valid:f=>100*f.valid/f.reuse,
 contacts:f=>f.contacts/f.n,bites:f=>f.bites/f.n,harm:f=>f.harm/f.n,clean:f=>f.clean/f.n,
 reactions:f=>f.reactions/f.n,correct:f=>100*f.correct/f.reactions,net:f=>f.net/f.n,
 retained:f=>f.retained/f.n,distress:f=>100*f.distress/f.lived,alive:f=>100*f.alive/f.n,
 maturity:f=>100*f.young/f.n,lived:f=>f.lived/f.n,eggs:f=>f.eggs/f.n,
 earlyHunt:f=>100*f.juvenileHunt/f.n,earlyLoss:f=>100*f.juvenileLoss/f.n}
function report(name,rows,seeds,modes,ticks,metrics=measures){
 assert.equal(rows.length,seeds.length*modes.length)
 const values={}
 for(const mode of modes){
  const group=seeds.map(seed=>rows.find(r=>r.mode===mode&&r.seed===seed))
  const series=values[mode]={}
  for(const r of group){
   assert(r)
   if(r.founders){
    const f=r.founders
    assert.equal(r.ticks,ticks)
    assert(f.alive<=f.n&&f.lived<=ticks*f.n)
    assert.equal(f.contacts,f.sampled+f.skip)
    assert.equal(f.reactions,f.mixed+f.silent+f.ambiguous+f.clean+f.missed)
    assert.equal(f.ordinary,f.reactions+f.pending)
    assert(Math.abs(f.absorbed+f.gut-f.swallowed)<1e-6)
    if(['aim','blend','random'].includes(mode))assert.equal(f.n,93)
    if(mode==='blend')assert.equal(f.steering,0)
   }else{
    assert.equal(r.n,108)
    assert(r.nearHits<=r.hits)
    if(mode==='silent')assert.equal(r.reflex,0)
   }
  }
  for(const [key,read] of Object.entries(metrics)){
   const x=group.map(r=>read(r.founders||r,r))
   if(key==='valid'&&!x.every(Number.isFinite))continue
   assert(x.every(Number.isFinite))
   series[key]=x
  }
 }
 console.log(name,modes.join(' / '))
 for(const key of Object.keys(metrics)){
  if(modes.some(m=>!values[m][key]))continue
  const avgs=modes.map(m=>round(mean(values[m][key])))
  const diff=(a,b)=>interval(values[a][key].map((v,i)=>v-values[b][key][i]))
  if(seeds.length===24)console.log(key,avgs,diff('aim','blend'),diff('aim','random'))
  else console.log(key,avgs)
 }
}
const steering=require('./pursuit-study.cjs')
report('Steering',require('./pursuit-results.json'),steering.seeds,steering.modes,600)
report('Long pilot',require('./pursuit-pilot.json'),['kelp-pilot-a','kelp-pilot-b'],['v35','v36','blend','aim'],3000)
if(process.argv.includes('--steering'))process.exit(0)
const school=require('./nursery-study.cjs')
report('Childhood',require('./nursery-results.json'),school.seeds,school.modes,900,
 {...measures,hunters:(_,r)=>r.hunters,final:(_,r)=>r.hunters+r.founders.alive+(r.offspring.alive||0)})
const pain=require('./pain-study.cjs')
report('Body map',require('./pain-results.json'),pain.seeds,pain.modes,600,
 {hits:r=>r.hits*1000/r.lived,rapid:r=>r.nearHits*1000/r.lived,alive:r=>100*r.alive/r.n,
 gills:r=>r.gills*100/r.lived,gut:r=>r.gut*100/r.lived,withdrawals:r=>r.reflex*100/r.lived})
