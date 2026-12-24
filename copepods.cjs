'use strict'
// The initial copepods replace paid plankton in the same locations.
const assert=require('node:assert/strict')
const {setup}=require('./longevity-study.cjs'),P=require('./passage'),L=require('./longevity'),F=require('./food-web')
const total=(rows,f)=>rows.reduce((n,r)=>n+f(r),0)
function census(p){
 const s=p.web.pods
 const animals=p.food.filter(f=>f.pod)
 assert.equal(animals.length,s.founders+s.births-s.deaths-s.hunter-s.grazer)
 for(const f of animals)assert(f.kind===0&&f.pod.energy>0&&f.pod.energy<=72&&Number.isFinite(f.x+f.y+f.z))
 return {...s,n:animals.length,energy:total(animals,f=>F.price(f))}
}
function run(seed,end=1500){
 const w=F.enable(setup(seed,'long'),{pods:true})
 L.begin(w)
 const history=[],errors=[0,0,0],missing=[null,null,null]
 const opening=w.basins.map(b=>b.web.opening)
 for(let t=1;t<=end;t++){
  P.advance(w)
  const pod=w.basins.map(census)
  for(const [i,p] of w.basins.entries()){
   const e=Math.abs(F.audit(p).error)
   assert(e<1e-5,seed+' '+t+' '+e)
   errors[i]=Math.max(errors[i],e)
  }
  const cells=w.basins.flatMap(p=>p.cells),h=cells.filter(c=>c.hunter).length
  const counts=[cells.length-h,h,total(pod,s=>s.n)]
  counts.forEach((n,i)=>{if(!n)missing[i]??=t})
  if(!(t%250))history.push([...counts,w.lifetimes.alive,w.lifetimes.adultYoung])
 }
 return {seed,end,opening,history,missing,errors,basins:w.basins.map(census)}
}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2])))
module.exports={run,census}
