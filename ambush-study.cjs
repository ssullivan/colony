'use strict'
// New ocean seeds for transfer, distinct from the six controlled tanks.
const {modes}=require('./ambush-tank.cjs')
const F=require('./frontier'),A=require('./patient'),web=require('./food-web')
const seeds=Array.from({length:6},(_,i)=>'estuary105-'+(i+1))
const assert=require('node:assert/strict')
function run(mode,seed){
 assert(seeds.includes(seed)&&modes.includes(mode))
 const w=A.enable(F.start(seed,'loop'),'learn',mode==='previous'?null:mode)
 const fish=()=>w.basins.flatMap(p=>p.cells)
 const hunters=fish().filter(c=>c.hunter&&c.arms.style===2)
 assert.equal(hunters.length,2)
 const opening=w.basins.reduce((s,p)=>s+p.web.opening,0)
 const ticks=900
 let error=0
 for(let t=0;t<ticks;t++){
  F.advance(w)
  for(const p of w.basins){
   error=Math.max(error,Math.abs(web.audit(p).error))
   assert(error<1e-5)
  }
 }
 const alive=fish(),pools=w.basins.concat(Object.values(w.ocean.rest))
 const rows=hunters.map(c=>{
  const m=c.patient,b=m.ambush
  if(b)assert([...b.w.flat(),...b.prey].every(Number.isFinite))
  if(mode==='fixed')assert.equal(m.updates,0)
  return {id:c.id,alive:alive.includes(c),age:c.age,meals:c.diet100.meals,lit:m.lit,
   net:+((c.intake100||0)-m.burn).toFixed(3),bursts:m.bursts,misses:m.misses,
   updates:m.updates,gut:m.lessons,changes:b?.changes,starts:b?.starts,encounters:b?.encounters}
 })
 const totals=key=>pools.reduce((s,p)=>s+p.patient[key],0)
 return {mode,seed,ticks,opening,error,drawn:totals('drawn'),avoided:totals('avoided'),
  silverLessons:totals('lessons'),silvers:w.basins.reduce((s,p)=>s+p.web.shoal.fish.length,0),rows}
}
if(require.main===module)console.log(JSON.stringify(run(...process.argv.slice(2))))
module.exports={seeds,modes}
