'use strict'
const {run}=require('./nest-study.cjs'),{seeds}=require('./reward-study.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
const {paired}=require('./silver-report.cjs'),T=require('./approach-trial'),W=require('./aim-weights'),{rng}=require('./credit-train.cjs')
const sum=a=>a.reduce((s,n)=>s+n,0)
function probes(){
 const results=[]
 const r=rng(447701)
 for(const stone of [false,true]){
  const cases=Array.from({length:1024},()=>({...T.sample(r),stone}))
  for(const method of ['direct','aim']){
   const rows=cases.map(c=>T.run(method==='aim'?W.motor:null,c))
   const contacts=rows.filter(x=>x.contact)
   results.push({stone,method,contacts:contacts.length,landed:sum(rows.map(r=>+r.delivered)),
    strokes:sum(rows.map(r=>r.stroke))/rows.length,error:sum(contacts.map(r=>r.error))/contacts.length*180/Math.PI})
  }
 }
 console.table(results)
}
function report(dir){
 const data=dir?Object.fromEntries(['angle','bank'].map(m=>[m,seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'-'+m+'.json')))])):require('./approach-results.json')
 const prev=require('./reward-results.json')
 const all={...data,nudge:prev.nudge,practised:prev.practised,reward:prev.reward}
 const measure=(m,k)=>all[m].map(r=>r[k]??sum(r.basins.map(b=>b[k]??b.approach?.[k]??b.motion?.[k]??0)))
 for(const m of Object.keys(all)){
  const rows=all[m]
  assert.equal(rows.length,seeds.length)
  for(const [i,r] of rows.entries()){
   assert.equal(r.seed,seeds[i])
   assert.equal(r.mode,m==='bank'?'angle':m)
   assert.equal(r.basins.length,3)
   assert.equal(r.error.length,3);assert(r.error.every(x=>x>=0&&x<1e-5))
   for(const [j,b] of r.basins.entries()){
    assert.equal(b.need,prev.practised[i].basins[j].need)
    assert.equal(b.placed,b.skips+b.attempts)
    if(data[m]){
     assert(b.approach.plans>=b.approach.pushPlans&&b.approach.strokes>0)
     assert(b.motion.observed+b.motion.missed<=b.motion.pushes)
     assert.equal(r.banking,m==='bank')
    }
   }
  }
  console.log(m,Object.fromEntries(['plans','pushPlans','strokes','pushes','arrived','falls','placed','finished','alive','adults'].map(k=>[k,sum(measure(m,k))])))
 }
 for(const [a,b] of [['angle','practised'],['angle','nudge'],['bank','angle']]){
  console.log(a+' minus '+b,Object.fromEntries(['arrived','finished','alive','adults'].map(k=>[k,paired(measure(a,k),measure(b,k))])))
 }
 if(dir)fs.writeFileSync('approach-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module){
 const [cmd,i,mode]=process.argv.slice(2)
 if(cmd==='--one'){
  assert(seeds[i]&&['angle','bank'].includes(mode))
  const banking=mode==='bank'
  console.log(JSON.stringify({...run(seeds[i],'angle',true,null,{bank:banking}),banking}))
 }else{
  probes()
  if(cmd!=='--probes')report(cmd)
 }
}
