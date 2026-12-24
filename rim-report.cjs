'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {modes,seeds}=require('./rim-study.cjs'),{paired}=require('./silver-report.cjs')
const {bout}=require('./nest-practice')
const changes=['none','take','add','shift']
function probes(){
 const counts={}
 for(const mode of modes){
  const results=counts[mode]={}
  for(const change of changes){
   const row=results[change]={n:0,exact:0,early:0,late:0,never:0,finished:0,sawLoss:0,sawGain:0,retained:0}
   // Same training, same initial heading and same shelf in all arms.
   // A two-piece rim could already be ready before the fish returns.
   for(const need of [3,4])for(let i=0;i<32;i++){
    const a=i*2.39996,practice=bout(need,'pulse',1,0,a,false)
    assert(practice.secure)
    for(const v of [.6,1,1.45]){
     const r=bout(need,mode,v,practice.bias,a+.4,false,change)
     assert(r.away>r.decisions[0].t&&r.away<r.decisions[1].t)
     const attempt=r.decisions.find(d=>d.attempt)
     const key=!attempt?'never':attempt.support<need?'early':attempt.support>need?'late':'exact'
     row[key]++;row.n++
     row.finished+=+r.secure
     row.sawLoss+=+(r.decisions[1].lost>0)
     row.sawGain+=+(r.decisions[1].found>0)
     row.retained+=+r.decisions.some(d=>d.remembered>0)
    }
   }
  }
  console.log(mode);console.table(results)
 }
 return counts
}
const sum=a=>a.reduce((n,v)=>n+v,0)
function report(){
 const dir=process.argv[2]
 const data=dir?Object.fromEntries(modes.map(mode=>[mode,seeds.map(seed=>
  JSON.parse(fs.readFileSync(dir+'/'+seed+'-'+mode+'.json')))])):require('./rim-results.json')
 const measure=(mode,key)=>data[mode].map(r=>r[key]??sum(r.basins.map(b=>b[key]??b.wash[key]??b.observations?.[key]??0)))
 for(const mode of modes){
  assert.equal(data[mode].length,seeds.length)
  for(const [i,r] of data[mode].entries()){
   assert.equal(r.seed,seeds[i]);assert.equal(r.mode,mode)
   assert(r.error.length===3&&r.error.every(e=>e>=0&&e<1e-5))
   assert.equal(r.basins.length,3)
   for(const [j,b] of r.basins.entries()){
    const ref=data.pulse[i].basins[j]
    assert.equal(b.mode,mode)
    assert.equal(b.need,ref.need);assert.equal(b.sites,ref.sites)
    assert.equal(b.placed,b.attempts+b.skips)
    assert.equal(b.lifts,b.drops+b.carried)
    assert(b.finished<=b.attempts&&b.placed+b.spills<=b.drops)
    assert(b.wash.swept>=0&&b.wash.swept<=b.placed)
    if(mode!=='pulse'){
     const o=b.observations
     assert.equal(o.looks,b.placed)
     assert(o.recalls<=o.looks&&o.changed<=o.looks)
     if(mode==='glance')assert.equal(o.recalls+o.found+o.lost,0)
    }
   }
  }
  const keys=['swept','lifts','placed','attempts','finished','recalls','changed','lost','found','alive','adults']
  console.log(mode,Object.fromEntries(keys.map(k=>[k,sum(measure(mode,k))])),Math.max(...data[mode].flatMap(r=>r.error)))
  if(mode!=='map')for(const k of ['attempts','finished','alive','adults'])console.log('map minus '+mode,k,paired(measure('map',k),measure(mode,k)))
 }
 probes()
 if(dir)fs.writeFileSync('rim-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module)report()
module.exports={probes}
