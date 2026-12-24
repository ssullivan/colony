'use strict'
const P=require('./pond'),L=require('./language'),I=require('./integrated')
const seeds=['delta','shelf','kelp','tide','coral','inlet']
const conditions=['pond','language','silent','hybrid','combined','deaf']
function run(seed,condition){
 const p=P.pond(seed,true,'deep','column',true,true)
 P.setPredation(p,true)
 if(['language','silent','combined','deaf'].includes(condition))L.enable(p)
 if(['hybrid','combined','deaf'].includes(condition))I.enable(p)
 if(condition==='deaf'||condition==='silent')p.language.deaf=true
 const probes=L.types.map(()=>({exposed:0,changed:0}))
 let livingTicks=0,day24
 while(p.cells.length&&p.t<6000){
  livingTicks+=p.cells.length
  P.step(p)
  if(p.t===2400)day24={alive:p.cells.length,livingTicks,births:p.births-54}
  if(condition==='combined'&&p.t%10===0)for(const c of p.cells){
   const original=P.decide(p,c)
   if(original.integration.next.asleep)continue
   const raw=original.language.raw
   for(const [i,k] of L.types.entries()){
    const signals=i===0?raw.slice(0,6):raw.slice(i*3+3,i*3+6)
    if(Math.max(...signals)<=.01)continue
    probes[i].exposed++
    const language={...p.language,listen:{...p.language.listen,[k]:false}}
    const other=P.decide({...p,language},c)
    if(['turn','thrust','dive'].some(key=>Math.abs(original[key]-other[key])>=.01))probes[i].changed++
   }
  }
 }
 const m=p.integrated,l=p.language
 return {seed,condition,day24:day24||{alive:0,livingTicks,births:p.births-54},ticks:p.t,alive:p.cells.length,hunters:p.cells.filter(c=>c.hunter).length,
  livingTicks,births:p.births-54,kills:p.hunts,alarms:p.race.alarms,
  ...(m?{sleep:m.sleep,dreams:m.dreams,trials:m.trials,accepted:m.accepted,loss:m.error,samples:m.samples,brainCost:m.energy}:{}),
  ...(l?{signalCost:l.energy,sent:l.stats.map(s=>s.n),heard:l.received}:{}),
  ...(condition==='combined'?{probes}:{})}
}
if(process.argv[2]){
 const seed=process.argv[2]
 const runs=conditions.map(condition=>run(seed,condition))
 console.log(JSON.stringify(runs))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 const rows=[]
 async function batch(){
  for(let i=0;i<seeds.length;i+=6){
   const entries=await Promise.all(seeds.slice(i,i+6).map(seed=>launch(process.execPath,[__filename,seed])))
   for(const entry of entries){
    const runs=JSON.parse(entry.stdout)
    console.error(runs.map(r=>[r.seed,r.condition,r.alive,r.births]))
    rows.push(...runs)
   }
  }
  console.log(JSON.stringify(rows,null,2))
 }
 batch()
}
