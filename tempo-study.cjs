'use strict'
const {run}=require('./nest-study.cjs'),assert=require('node:assert/strict')
const seeds=Array.from({length:12},(_,i)=>'undertow-'+i)
const [, ,cmd,i,mode]=process.argv
if(cmd==='--one'){
 assert(seeds[i]&&['angle','reward','tempo','untimed','timeonly'].includes(mode))
 console.log(JSON.stringify(run(seeds[i],mode,true)))
}
else{
 const fs=require('node:fs'),{paired}=require('./silver-report.cjs'),T=require('./tempo')
 const modes=['reward','angle',...T.modes]
 const data=cmd?Object.fromEntries(modes.map(k=>[k,seeds.map((_,i)=>
  JSON.parse(fs.readFileSync(cmd+'/'+i+'-'+k+'.json')))])):require('./tempo-results.json')
 const sum=xs=>xs.reduce((s,n)=>s+n,0)
 const metric=(k,name)=>data[k].map(r=>r[name]??sum(r.basins.map(b=>
  b[name]??b.motion?.[name]??b.approach?.[name]??b.tempo?.[name]??0)))
 for(const k of modes){
  assert.equal(data[k].length,12)
  for(const [i,r] of data[k].entries()){
   assert.equal(r.seed,seeds[i]);assert.equal(r.mode,k)
   assert.equal(r.basins.length,3);assert.equal(r.error.length,3)
   assert(r.error.every(e=>e>=0&&e<1e-5))
   for(const [j,b] of r.basins.entries()){
    const control=data.reward[i].basins[j]
    assert.equal(b.need,control.need);assert.equal(b.sites,control.sites)
    assert.equal(b.placed,b.attempts+b.skips)
    if(!T.modes.includes(k))continue
    const {push,carry,censored,changed,byRisk,byTime}=b.tempo
    assert.equal(b.approach.plans,push.ended+carry.ended+censored+b.pending)
    assert.equal(push.unseen,b.motion.missed)
    assert(push.ended-push.broken<=b.motion.pushes)
    assert(carry.ended-carry.broken<=b.lifts)
    assert(push.ticks>=push.ended&&carry.ticks>=carry.ended)
    assert(changed<=b.approach.plans&&byTime<=b.approach.plans&&byRisk<=b.approach.plans)
    if(k==='untimed'){assert.equal(byTime,0);assert.equal(changed,byRisk)}
    if(k==='timeonly'){assert.equal(byRisk,0);assert.equal(changed,byTime)}
   }
  }
  const fields=['plans','pushPlans','strokes','pushes','arrived','placed','finished','alive','adults']
  if(T.modes.includes(k))fields.push('changed','byTime','byRisk','censored','pending')
  console.log(k,JSON.stringify(Object.fromEntries(fields.map(f=>[f,sum(metric(k,f))]))))
  if(T.modes.includes(k))for(const a of ['push','carry']){
   const all=data[k].flatMap(r=>r.basins.map(b=>b.tempo[a]))
   console.log(a,Object.fromEntries(Object.keys(all[0]).map(f=>[f,sum(all.map(x=>x[f]))])))
  }
 }
 for(const [a,b] of [['tempo','angle'],['tempo','reward'],['tempo','untimed'],['tempo','timeonly'],['untimed','angle'],['timeonly','angle']]){
  console.log(a+' minus '+b,JSON.stringify(Object.fromEntries(['adults','finished','alive','strokes','pushPlans'].map(k=>[k,paired(metric(a,k),metric(b,k))]))))
 }
 if(cmd)fs.writeFileSync('tempo-results.json',JSON.stringify(data)+'\n')
}
