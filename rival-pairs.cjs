'use strict'
// Swap the age assignment while retaining starting positions, energy,
// sight, spines, ordinary food and the rest of the other basin residents.
const {ocean,seeds}=require('./rival-study.cjs')
const P=require('./pond'),R=require('./rivals'),W=require('./food-web'),assert=require('node:assert/strict')
function pairs(seed){
 assert(seeds.includes(seed))
 const basin=R.shared(ocean(seed,'learn')).basins[0],rows=[]
 for(const ages of [[0,0],[420,0],[0,420]]){
  const p=structuredClone(basin),hunters=p.cells.filter(c=>c.hunter)
  assert.equal(hunters.length,2)
  hunters.forEach((h,i)=>h.age=ages[i])
  const possible=hunters.map((h,i)=>R.fits(h,hunters[1-i]))
  let nearest=Infinity,error=0
  for(let t=0;t<180;t++){
   const [h,o]=hunters
   if(p.cells.includes(h)&&p.cells.includes(o))nearest=Math.min(nearest,Math.hypot(h.x-o.x,h.y-o.y,h.z-o.z))
   P.step(p)
   error=Math.max(error,Math.abs(W.audit(p).error))
   assert(error<1e-5)
  }
  rows.push({ages,possible,nearest,error,fish:hunters.map(h=>({id:h.id,style:h.arms.style,changes:h.rival.changed,starts:h.rival.counts,
   eaten:h.rival.meals,repelled:h.rival.rebuffed,lessons:h.rival.lessons}))})
 }
 return {seed,rows}
}
if(require.main===module)console.log(JSON.stringify(pairs(process.argv[2])))
