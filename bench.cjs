// Comparing paired held-out scenes, one vote per founder, no population effects.
const {pond}=require('./pond.js')
const {run,modes}=require('./trials.js')
const assert=require('node:assert/strict')
const founders=['moss','opal','brine'].flatMap(seed=>pond(seed).cells)
const configs=[
 ...modes,
 ['No focus',{forecast:true,reinforce:true}],
 ['No practice',{...modes.at(-1)[1],cold:true}]
]
for(const opts of process.argv.includes("--moving")?[{moving:true}]:[{},{clutter:4},{clutter:3,flow:.38},{moving:true}]){
 console.log('Scene',JSON.stringify(opts),founders.length,'founders')
 const rates={}
 const variants=opts.moving?[...configs,['No tracking',{...modes.at(-1)[1],tracking:false}]]:configs
 for(const [label,mode] of variants){
  let hits=0,ticks=0
  for(const c of founders){
   const result=run(c.brain,mode,{...opts,training:mode.cold?0:6})
   hits+=result.hits
   ticks+=result.ticks
  }
  const count=founders.length*12
  rates[label]=hits/count
  console.log(label,hits+'/'+count,(100*rates[label]).toFixed(1)+'%',(ticks/count).toFixed(1),'ticks per trial')
 }
 if(opts.moving)assert(rates.Combined>rates['No tracking']+.3)
 assert(rates.Combined>rates.Inherited+.3)
 assert(rates.Combined>rates['No practice']+.3)
}
