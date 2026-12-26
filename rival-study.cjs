'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),F=require('./frontier'),I=require('./intercept'),A=require('./patient'),web=require('./food-web')
const seeds=Array.from({length:6},(_,i)=>'straits108-'+(i+1))
const modes=['v107','fixed','learn']
function ocean(seed,mode){
 return I.enable(A.enable(F.start(seed,'loop'),'learn','learn'),mode==='v107'?107:108,mode==='fixed'?'fixed':'learn')
}
function run(mode,seed,paired=false){
 const ticks=paired?180:900
 assert(seeds.includes(seed)&&modes.includes(mode))
 const w=ocean(seed,mode)
 if(paired)require('./rivals').shared(w)
 const fish=()=>w.basins.flatMap(p=>p.cells)
 const founders=fish().filter(c=>c.hunter)
 const opening=w.basins.reduce((s,p)=>s+p.web.opening,0)
 let error=0
 const hunters=new Set(founders)
 for(let i=0;i<ticks;i++){
  F.advance(w)
  for(const p of w.basins){
   error=Math.max(error,Math.abs(web.audit(p).error))
   assert(error<1e-5)
   for(const c of p.cells)if(c.hunter)hunters.add(c)
  }
 }
 const alive=fish()
 const rows=[...hunters].map(c=>{
  const m=c.rival
  if(m){
   assert(m.w.flat().every(Number.isFinite))
   if(mode==='fixed')assert(!m.updates)
  }
  return {id:c.id,style:c.arms.style,alive:alive.includes(c),age:c.age,meals:c.diet100.meals,
   leads:c.intercept.lead,motion:c.intercept.lessons,energy:+((c.intake100||0)-c.patient.burn).toFixed(2),
   encounters:m?.encounters,starts:m?.counts,changes:m?.changed,updates:m?.updates,rebuffed:m?.rebuffed,
   rivals:m?.meals,gut:m?.lessons}
 })
 assert.equal(founders.length,6)
 return {seed,mode,ticks,opening,error,grazers:alive.filter(h=>!h.hunter).length,rows}
}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],process.argv[3],process.argv[4]==='paired')))
module.exports={ocean,run,modes,seeds}
