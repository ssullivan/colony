'use strict'
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
const Body=require('./body'),B=require('./sea'),E=require('./expectations')
const seeds=['delta','shelf','kelp','tide','coral','inlet','shoal','mangrove','seagrass','atoll','brine','lagoon']
function run(seed,policy){
 const p=P.pond(seed,true,'deep','column',true,true)
 P.setPredation(p,true)
 E.enable(Body.enable(B.enable(S.enable(I.enable(L.enable(p))))),policy)
 let livingTicks=0,exposed=0,changed=0,low=0,distress=0
 while(p.cells.length&&p.t<6000){
  livingTicks+=p.cells.length
  P.step(p)
  for(const c of p.cells){
   if(p.sea.oxygen[B.index(c)]<.35)low++
   if(c.body.distress>.35)distress++
   if(policy==='score'||p.t%10)continue
   const a=P.decide(p,c)
   if(a.integration.next.asleep||!a.contact)continue
   exposed++
   const other=P.decide({...p,outcomes:{...p.outcomes,policy:'score'}},c)
   if(['turn','thrust','dive'].some(k=>Math.abs(a[k]-other[k])>=.01))changed++
  }
 }
 return {seed,policy,ticks:p.t,alive:p.cells.length,hunters:p.cells.filter(c=>c.hunter).length,
  pumping:p.physiology.pumping,strain:p.physiology.strain,decisions:p.physiology.ticks,
  livingTicks,births:p.births-54,kills:p.hunts,harvest:p.sea.harvest,low,distress,
  ...(policy!=='score'?{exposed,changed}:{}),...p.outcomes}
}
if(process.argv[2]){
 console.log(JSON.stringify(['selective','split','score'].map(mode=>run(process.argv[2],mode))))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(seeds.map(async seed=>{
  const result=await launch(process.execPath,[__filename,seed])
  const runs=JSON.parse(result.stdout)
  console.error(seed,runs.map(r=>r.alive))
  return runs
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
