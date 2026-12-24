'use strict'
const {pond,setPredation,step}=require('./pond.js')
const arms=require('./arms.js')
const args=process.argv.slice(2)
const fixedRoles=args[0]==='--fixed'
if(fixedRoles)args.shift()
const days=Number(args.shift()||60)
console.log(fixedRoles?'Fixed roles':'Role switching enabled')
console.log('seed day grazers living(P/A/L) kills(P/A/L) blocks alarmResponses roleRecruits originalLine ticksWithoutHunters power/camouflage/spines/schooling')
for(const seed of args.length?args:['delta','shelf','kelp','tide','coral']){
 const p=pond(seed,true,'mixed','column',true,true)
 setPredation(p,true)
 p.race.fixedRoles=fixedRoles
 let absent=0
 for(let i=0;i<=days*100;i++){
  if(i&&!p.cells.some(c=>c.hunter))absent++
  if(i%1000===0||i===days*100||!p.cells.length){
   const {counts,power,pattern,spines,school}=arms.stats(p)
   const hunters=counts.reduce((a,b)=>a+b,0)
   console.log(seed,i/100,p.cells.length-hunters,counts.join('/'),p.race.kills.join('/'),
    p.race.blocks,p.race.alarms,p.race.recruits,p.cells.filter(c=>c.originalHunter).length,absent,[power,pattern,spines,school].map(x=>x?.toFixed(2)??'-').join('/'))
  }
  if(!p.cells.length)break
  if(i<days*100)step(p)
 }
}
