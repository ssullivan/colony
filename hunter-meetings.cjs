'use strict'
// Run each sea in its own Node process. Identity is only used by the observer.
const assert=require('node:assert/strict')
const {seeds}=require('./rival-study.cjs')
const F=require('./frontier'),A=require('./patient'),I=require('./intercept'),R=require('./rivals'),web=require('./food-web')
const [school,seed]=process.argv.slice(2)
assert(['coast','hunters'].includes(school)&&seeds.includes(seed))
const w=R.shared(I.enable(A.enable(F.start(seed,'loop',school),'learn','learn'),108))
const residents=()=>w.basins.flatMap(p=>p.cells)
const founders=residents(),hunters=new Set(),seen=new Map()
let tick,opening=0,newPairs=0,repeats=0
const plan=R.plan
R.plan=function(p,c,a,range,world){
 const result=plan(p,c,a,range,world)
 if(a.rival108){
  const o=p.cells.find(o=>R.witness(a,o))
  const key=[c.id,o.id].sort().join('-')
  if(!seen.has(key)){
   if(tick===1)opening++
   else newPairs++
  }else if(tick-seen.get(key)>50)repeats++
  seen.set(key,tick)
 }
 return result
}
for(tick=1;tick<=900;tick++){
 for(const c of residents())if(c.hunter)hunters.add(c)
 F.advance(w)
 for(const p of w.basins)assert(Math.abs(web.audit(p).error)<1e-5)
}
const alive=new Set(residents())
const survived=h=>founders.filter(c=>!!c.hunter===h&&alive.has(c)).length
const sum=f=>[...hunters].reduce((n,c)=>n+f(c.rival),0)
console.log(JSON.stringify({school,seed,opening,newPairs,repeats,updates:sum(m=>m.updates),
 kills:sum(m=>m.meals),hunterSurvivors:survived(true),grazerSurvivors:survived(false)}))
