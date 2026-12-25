'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {seeds,categories,empty,add}=require('./energy-study.cjs')

const groups={
 brain:['cortex','temporal','learning','forecast'],
 harmful:['harm'],breeding:['brood'],maintenance:['basal','vision','agility','traits','old'],
 signals:['calls','scent','social'],movement:['motor','dive','pitch'],
 environment:['gills','thermal','hypoxia'],defence:['arms'],foraging:['taste','silt'],carrying:['shell']
}
assert.deepEqual(Object.values(groups).flat().sort(),[...categories].sort())
const count=(rows,pred)=>rows.filter(pred).length
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0)
const rounded=n=>+n.toFixed(6)
function ledger(fish,part='total'){
 const b=empty()
 for(const f of fish)add(b,f[part])
 const amounts=Object.fromEntries(Object.entries(groups).map(([name,keys])=>[name,sum(keys,k=>b[k])]))
 assert(Math.abs(sum(Object.values(amounts),x=>x)-b.spent)<1e-6)
 return Object.fromEntries(Object.entries({n:fish.length,...b,...amounts}).map(([k,v])=>[k,rounded(v)]))
}
function outcomes(fish){
 const founders=fish.filter(f=>!f.born),dead=fish.filter(f=>f.outcome==='energy')
 return {
  founders:founders.length,founderTicks:sum(founders,f=>f.total.ticks),
  survived:count(founders,f=>f.outcome==='alive'),born:fish.length-founders.length,
  adultYoung:count(fish,f=>f.born&&f.total.ticks>=180),captures:count(fish,f=>f.outcome==='caught'),
  energyDeaths:dead.length,unfed:count(dead,f=>!f.total.bites),noGain:count(dead,f=>!f.total.food),
  plankton:sum(fish,f=>f.plankton??0),fed:count(fish,f=>f.total.bites>0),
  noGainLast:count(dead,f=>!f.recent.food),hurtLast:count(dead,f=>f.recent.harm>0),
  carryingFood:count(dead,f=>f.pending>0),parents:count(dead,f=>f.total.brood>0),
  lastBrood:count(dead,f=>f.recent.brood>0),starts:rounded(sum(fish,f=>f.start)),ends:rounded(sum(fish,f=>f.end)),
  founderBites:sum(founders,f=>f.total.bites)
 }
}
function read(dir,seed,arm){
 const run=JSON.parse(fs.readFileSync(path.join(dir,seed+(arm==='base'?'':'-'+arm)+'.json')))
 assert(run.ticks===1500&&run.seed===seed&&run.worst<1e-8)
 assert(!!run.chain===['web','bridge','open','wild','family'].includes(arm))
 if(run.chain)assert(run.chain.maxBasinError<1e-5)
 assert(!!run.starter===(arm==='starter'||arm==='bridge'))
 assert((run.rate??1)===(arm==='half'?.5:1)&&run.marks===(arm!=='off'))
 if(arm==='wild'||arm==='family')assert.equal(run.care??false,arm==='family')
 const founders=run.fish.filter(f=>!f.born)
 assert.equal(count(founders,f=>f.role==='hunter'),6)
 assert.equal(count(founders,f=>f.role==='grazer'),30)
 for(const f of run.fish){
  assert(f.total.ticks>=0&&f.total.ticks<=run.ticks-f.born)
  if(f.outcome==='alive')assert.equal(f.total.ticks,run.ticks-f.born)
  assert(Math.abs(f.total.spent-sum(categories,k=>f.total[k]))<1e-6)
  assert.equal(f.recent.ticks,Math.min(100,f.total.ticks))
  assert(Math.abs(f.start+f.total.food-f.total.spent-f.end)<1e-6)
  assert(f.role==='hunter'?f.total.shell===0:f.total.ticks>0||f.born===run.ticks)
 }
 return run
}
const roles=['grazer','hunter']
function compile(dir,live=false){
 const arms={}
 const signatures={}
 for(const arm of live?['wild','family']:['base','off','half','starter','web','bridge','open','wild','family']){
  const runs=seeds.map(seed=>read(dir,seed,arm))
  const perSeed=runs.map(r=>{
   const ids=r.fish.filter(f=>!f.born).map(f=>[f.id,f.role,f.start])
   signatures[r.seed]??=ids
   assert.deepEqual(signatures[r.seed],ids)
   const row={seed:r.seed,chain:r.chain,family:r.family}
   for(const role of roles){
    const fish=r.fish.filter(f=>f.role===role)
    row[role]={...outcomes(fish),total:ledger(fish)}
    if(role==='hunter')assert.equal(row.hunter.total.bites-row.hunter.plankton,row.grazer.captures+(r.chain?.silversEaten??0))
   }
   return row
  })
  const pooled={}
  for(const role of roles){
   const fish=runs.flatMap(r=>r.fish.filter(f=>f.role===role))
   const dead=fish.filter(f=>f.outcome==='energy')
   pooled[role]={...outcomes(fish),total:ledger(fish),depleted:ledger(dead),last:ledger(dead,'recent'),
    surviving:ledger(fish.filter(f=>f.outcome==='alive'&&!f.born)),caught:ledger(fish.filter(f=>f.outcome==='caught'))}
  }
  arms[arm]={pooled,perSeed,worst:Math.max(...runs.map(r=>r.worst))}
 }
 // Reconcile the two original delta runs with the independently recorded v93 censuses.
 if(!live)for(const arm of ['base','off']){
  const prev=require('./coast-results.json').find(r=>r.t===1500&&r.mode==='coast'&&r.marks===(arm==='base'?'yes':'no'))
  const {hunter:h,grazer:g}=arms[arm].perSeed[0]
  assert.deepEqual([g.survived+h.survived,g.energyDeaths+h.energyDeaths,g.captures+h.captures,g.born+h.born],
   [prev.alive,prev.energy,prev.hunted,prev.born])
 }
 return {version:94,ticks:1500,groups,arms}
}
module.exports={groups,ledger,outcomes,compile}
if(require.main===module)console.log(JSON.stringify(compile(process.argv[2],process.argv.includes('--live')),null,1))
