'use strict'
const assert=require('node:assert/strict')
const {assess}=require('./web-report')
const L=require('./longevity')
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length
const files=['./web-results.json','./web-hunt-results.json','./web-larger-results.json']
for(const file of process.argv.length>2?process.argv.slice(2):files){
 const rows=require(file)
 const actual=assess(rows),mixed=file==='./web-results.json'
 const pilot=L.assess(require('./longevity-results.json'))
 assert.equal(actual.baseline,pilot.long.median)
 assert.equal(actual.median,mean(rows.map(r=>Math.ceil(r.median/10)*10)))
 assert.equal(actual.survived,rows.filter(r=>r.missing.every(t=>t===null)).length)
 for(const r of rows){
  const last=r.history.at(-1)
  assert.equal(last[2],0)
  const total=k=>r.basins.reduce((n,b)=>n+b[k],0)
  // Summing the three books must also balance with no external transfers.
  assert(Math.abs(total('opening')+total('sun')-total('heat')-total('stock'))<3e-5)
  for(const b of r.basins){
   assert(b.maxError>=Math.abs(b.error))
   assert(b.sun>0&&b.heat>0&&b.waste>0&&b.carcasses>0&&b.expired>0&&b.spawned>0)
   assert.equal(!!b.flexible,mixed)
   assert.equal(!!b.larger,file.includes('larger'))
  }
  for(const [i,[g,h,alive]] of r.history.entries()){
   const t=(i+1)*250
   assert((t<r.median)===(alive>=47))
   if(!g)assert(r.missing[0]&&r.missing[0]<=t)
   if(!h)assert(r.missing[1]&&r.missing[1]<=t)
  }
  if(r.feeding){
   assert.deepEqual(r.feeding.map(f=>f.t),[900,1800,3000,10000])
   const f=r.feeding.at(-1)
   assert.equal(f.incidental,total('incidental'))
   assert.equal(f.births,total('deaths')+last[0]+last[1]-108)
   assert.equal(f.adultYoung,last[3])
   assert(f.captures>0&&(mixed?f.incidental>0:f.incidental===0)&&f.captures+f.incidental<=f.bites)
  }
 }
 const broken=structuredClone(rows)
 assert.throws(()=>assess(broken.slice(1)))
 broken[0].basins[0].pools.fish++
 assert(!assess(broken).gates[0])
 const empty=structuredClone(rows)
 empty[0].missing[1]=224;empty[0].min[1]=0
 assert(!assess(empty).gates[1])
 const short=structuredClone(rows)
 short.forEach(r=>{r.median=880})
 assert(!assess(short).gates[2])
 console.log(file,actual)
}

if(process.argv.length===2){
 const [mixed,hunt,larger]=files.map(f=>require(f))
 const avg=(rows,fn)=>mean(rows.map(fn))
 const pilot=L.assess(require('./longevity-results.json')).rows.slice(0,12)
 const stats=xs=>{
  const m=mean(xs)
  const d=2.201*Math.sqrt(mean(xs.map(x=>(x-m)**2))/11)
  return [m,m-d,m+d].map(v=>+v.toFixed(2))
 }
 for(const [i,arm] of [mixed,hunt,larger].entries()){
  console.log(files[i])
  for(const [k,row] of arm.entries()){
   assert.equal(row.seed,pilot[k].seed)
   assert.deepEqual(row.basins.map(b=>b.opening),hunt[k].basins.map(b=>b.opening))
  }
  console.log('Mean paired differences and 95% t intervals across seas')
  console.log('Median vs v53',stats(arm.map((r,k)=>10*Math.ceil(r.median/10)-pilot[k].long.median)))
  console.log('Adult young per founder at day 30 vs v53',stats(arm.map((r,k)=>r.history[11][3]/93-pilot[k].long.adultYoung)))
  console.log('Seas with hunters on day 100',arm.filter(r=>r.history.at(-1)[1]>0).length)
  console.log('Seas with constant grazer presence',arm.filter(r=>r.min[0]>0).length)
  console.log('Minimum grazers',Math.min(...arm.map(r=>r.min[0])))
  console.log('Mean adult offspring per founder by day 100',avg(arm,r=>r.history.at(-1)[3]/93))
  console.log('First losses',arm.filter(r=>!r.min[1]).map(r=>[r.seed,r.missing[1]]))
 }
}
