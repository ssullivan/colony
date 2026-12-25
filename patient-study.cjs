'use strict'
// The same bodies and the same balanced starting styles in all arms.
const {seeds}=require('./century-study.cjs')
const assert=require('node:assert/strict'),F=require('./frontier'),web=require('./food-web'),A=require('./patient')
const modes=['balanced','fixed','learn'],roles=['Pursuer','Ambusher','Angler']
function run(mode,seed,ticks=900){
 assert(seeds.includes(seed)&&modes.includes(mode))
 const w=A.enable(F.start(seed,'loop'),mode)
 const fish=()=>w.basins.flatMap(p=>p.cells)
 const founders=fish(),hunters=founders.filter(c=>c.hunter)
 const opening=w.basins.reduce((s,p)=>s+p.web.opening,0)
 let error=0
 for(let i=0;i<ticks;i++){
  F.advance(w)
  for(const p of w.basins){
   error=Math.max(error,Math.abs(web.audit(p).error))
   assert(error<1e-5)
  }
 }
 const alive=fish()
 const pools=w.basins.concat(Object.values(w.ocean.rest))
 const silvers={drawn:0,avoided:0,lessons:0}
 for(const p of pools)if(p.patient)for(const k in silvers)silvers[k]+=p.patient[k]
 const rows=hunters.map(c=>{
  const m=c.patient
  if(m){
   assert(m.w.flat().every(Number.isFinite)&&Number.isFinite(m.burn))
   if(mode==='fixed')assert(m.updates===0)
  }
  return {id:c.id,style:roles[c.arms.style],alive:alive.includes(c),age:c.age,
   absorbed:+(c.intake100||0).toFixed(3),meals:c.diet100.meals,
   ...(m?{burn:+m.burn.toFixed(3),bursts:m.bursts,misses:m.misses,blocked:m.blocked,catches:m.catches}:{}),
   ...(m&&c.arms.style===2?{starts:m.counts,empty:m.empty,approaches:m.approaches,updates:m.updates,
    gut:m.lessons,lit:m.lit}:{})}
 })
 for(const style of roles)assert.equal(rows.filter(c=>c.style===style).length,2)
 return {mode,seed,ticks,opening,error,grazerFounders:alive.filter(c=>!c.hunter&&founders.includes(c)).length,
  hunterYoung:alive.filter(c=>c.hunter&&!founders.includes(c)).length,silvers,rows}
}
if(require.main===module)console.log(JSON.stringify(run(...process.argv.slice(2,4),Number(process.argv[4])||900)))
module.exports={run,modes,roles,seeds}
