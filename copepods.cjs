'use strict'
// The initial copepods replace paid plankton in the same locations.
const assert=require('node:assert/strict')
const {setup}=require('./longevity-study.cjs'),P=require('./passage'),L=require('./longevity'),F=require('./food-web')
const total=(rows,f)=>rows.reduce((n,r)=>n+f(r),0)
function census(p){
 const s=p.web.pods
 const animals=p.food.filter(f=>f.pod)
 assert.equal(animals.length,s.founders+s.births-s.deaths-s.hunter-s.grazer-(s.silver||0))
 for(const f of animals)assert(f.kind===0&&f.pod.energy>0&&f.pod.energy<=72&&Number.isFinite(f.x+f.y+f.z))
 return {...s,n:animals.length,energy:total(animals,f=>F.price(f))}
}
function run(seed,end=1500,shoal=false){
 const w=F.enable(setup(seed,'long'),{pods:true,shoal})
 L.begin(w)
 const history=[],errors=[0,0,0],missing=[null,null,null]
 if(shoal)missing.push(null)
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
  if(shoal){
   for(const p of w.basins){
    const s=p.web.shoal
    assert.equal(s.fish.length,s.founders+s.births-s.deaths-s.eaten)
    assert(s.fish.length<=18&&s.fish.every(c=>c.e>0&&Number.isFinite(c.e+c.a+c.x+c.y+c.z)))
    assert.equal(p.web.pods.silver,s.bites)
   }
   counts.push(total(w.basins,p=>p.web.shoal.fish.length))
  }
  counts.forEach((n,i)=>{if(!n)missing[i]??=t})
  if(!(t%250))history.push([...counts,w.lifetimes.alive,w.lifetimes.adultYoung])
 }
 const result={seed,end,opening,history,missing,errors,basins:w.basins.map(census)}
 if(shoal)result.schools=w.basins.map(p=>{
  const {fish,...s}=p.web.shoal
  return {...s,n:fish.length,energy:total(fish,c=>c.e),captures:p.hunts}
 })
 return result
}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],1500,process.argv[3]||false)))
module.exports={run,census}
