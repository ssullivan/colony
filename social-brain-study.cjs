'use strict'
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
const seeds=['delta','shelf','kelp','tide','coral','inlet']
function run(seed,mode){
 const p=P.pond(seed,true,'deep','column',true,true)
 P.setPredation(p,true)
 I.enable(L.enable(p))
 if(mode!=='v21')S.enable(p,mode)
 let livingTicks=0,exposed=0,changed=0
 while(p.cells.length&&p.t<6000){
  livingTicks+=p.cells.length
  P.step(p)
  if(mode==='individual'&&p.t%10===0)for(const c of p.cells){
   const a=P.decide(p,c)
   if(a.integration.next.asleep||!a.contact?.known)continue
   exposed++
   const other=P.decide({...p,social:{...p.social,mode:'anonymous'}},c)
   if(['turn','thrust','dive'].some(k=>Math.abs(a[k]-other[k])>=.01))changed++
  }
 }
 const s=p.social
 return {seed,mode,ticks:p.t,alive:p.cells.length,hunters:p.cells.filter(c=>c.hunter).length,
  livingTicks,births:p.births-54,kills:p.hunts,dreams:p.integrated.dreams,
  ...(s?{completed:s.completed,repeat:s.repeat,energy:s.energy,error:s.predictionError,
   anonymousError:s.anonymousError,exposed,changed}:{})}
}
if(process.argv[2]){
 console.log(JSON.stringify(['individual','anonymous','v21'].map(mode=>run(process.argv[2],mode))))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(seeds.map(async seed=>{
  const result=await launch(process.execPath,[__filename,seed])
  const runs=JSON.parse(result.stdout)
  console.error(seed,runs.map(r=>r.alive))
  return runs
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
