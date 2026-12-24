'use strict'
const assert=require('node:assert/strict')
const N=require('./anemones'),T=require('./passage'),A=require('./associations')
const {create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const split=450,end=900
const arms=['own','local','foreign','erase']
const seeds=Array.from({length:24},(_,i)=>'dart-'+i)
const grazers=w=>w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter&&c.gen===0).sort((a,b)=>a.id-b.id)
const map=w=>w.basins[0].anemones.sting.join('')
function grow(seed,other){
 const w=N.enable(create(seed))
 if(other===map(w))return
 for(let i=0;i<split;i++)T.advance(w)
 return w
}
function donate(home,away){
 const local=grazers(home),foreign=grazers(away)
 // Rotate all the local stores, including blank ones, by one fish.
 // Match the foreign donor to the LOCAL donor's count of distinct
 // painful cues and then total episodes. Ties rotate by recipient.
 return local.map((c,i)=>{
  const donor=local[(i+1)%local.length]
  assert.notEqual(c.id,donor.id)
  const context=donor.anemone.context
  let best=Infinity,record
  for(let k=0;k<foreign.length;k++){
   const r=foreign[(i+k)%foreign.length].anemone.context
   const d=10*Math.abs(context.links.length-r.links.length)+Math.abs(context.events.length-r.events.length)
   if(d<best){best=d;record=r}
  }
  return {id:c.id,own:c.anemone.context,local:context,foreign:record,erase:A.hatch()}
 })
}
function test(home,stores,arm){
 const w=structuredClone(home),school=grazers(w)
 const stats={n:school.length,memories:0,episodes:0,stings:0,nectar:0,alive:0,net:0,reserve:0,offspring:0,declines:0}
 const start=school.map((c,i)=>{
  const row=stores[i]
  assert.equal(row.id,c.id)
  const ctx=c.anemone.context=structuredClone(row[arm])
  stats.memories+=ctx.links.length;stats.episodes+=ctx.events.length
  return {energy:c.e,stings:c.anemone.stings,visits:c.anemone.visits,declines:c.anemone.declines}
 })
 const parents=new Set(school.map(c=>c.id))
 for(let t=split+1;t<=end;t++){
  T.advance(w)
  for(const p of w.basins)for(const c of p.cells)if(c.age===0&&parents.has(c.parent))stats.offspring++
 }
 const alive=new Set(grazers(w))
 stats.alive=alive.size
 school.forEach((c,i)=>{
  const s=start[i],m=c.anemone
  stats.stings+=m.stings-s.stings
  stats.nectar+=m.visits-s.visits-(m.stings-s.stings)
  stats.declines+=m.declines-s.declines
  stats.net+=c.e-s.energy
  if(alive.has(c))stats.reserve+=c.e
 })
 return stats
}
function run(seed){
 const home=grow(seed),before=grazers(home)
 let away,i=0
 while(!away)away=grow('donor-'+seed+'-'+i++,map(home))
 const stores=donate(home,away)
 const row={seed,donor:away.basins[0].seed,home:map(home),away:map(away),split,end,
  lived:before.length,visits:before.reduce((s,c)=>s+c.anemone.visits,0),
  matched:stores.filter(r=>r.local.links.length===r.foreign.links.length).length}
 for(const arm of arms)row[arm]=test(home,stores,arm)
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else batch(seeds.map(s=>[s]),__filename,8).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,donate,test}
