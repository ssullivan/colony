'use strict'

// Fixed exposure assay. Every copy gets exactly the same foods and
// stomach noise. Preference is read before the next pair is delivered.
const {create}=require('./passage-study.cjs'),J=require('./judgment'),U=require('./undertow')
const Body=require('./body'),D=require('./digestion')
const {seeds}=require('./digestion-study.cjs')
const copy=c=>structuredClone({gut:c.gut,palate:c.palate,body:c.body,strategy:c.strategy})
function run(p,gap,mode){
 const stats={gap,mode,pairs:0,score:0,first:0,late:0,lag:0,overlap:0,matched:0,ambiguous:0,meals:0}
 for(const animal of p.cells){
  const c=copy(animal)
  const q={...p,digestion:{...p.digestion,mode}}
  c.x=400;c.y=180;c.z=animal.id%2?18:156;c.e=80
  c.body.pressure=Body.pressure(c.z)
  let state=c.gut.state^0x19e435a1
  for(let i=0;i<12;i++){
   const safe=+(i>=6),other=1-safe
   const diff=D.estimate(q,c,safe)-D.estimate(q,c,other)
   const success=diff>0?1:diff<0?0:.5
   stats.score+=success;stats.pairs++
   if(i===6)stats.first+=success
   if(i%6>=4)stats.late+=success
   state=(Math.imul(state,1664525)+1013904223)>>>0
   const first=state>>>31
   for(let tick=0;tick<150;tick++){
    D.tick(q,c)
    if(tick===0||tick===gap){
     const kind=tick===0?first:1-first
     D.swallow(q,c,{shear:{choice:null}},kind,kind===safe?38:-16)
    }
   }
  }
  for(const k of ['lag','overlap','matched','ambiguous','meals'])stats[k]+=q.digestion[k]
 }
 return stats
}
const rows=[]
for(const seed of seeds){
 const p=D.enable(J.enable(U.enable(create(seed,true)))).basins[0]
 for(const gap of [4,26])for(const mode of Object.keys(D.policies))rows.push({seed,...run(p,gap,mode)})
}
console.log(JSON.stringify(rows,null,2))
