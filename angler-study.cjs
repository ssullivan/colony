'use strict'
// Count decisions inside the existing hunting circuit. Later circuits can
// still revise them. Distance here is an observer proxy before occlusion.
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),A=require('./arms'),T=require('./passage')
const seed=process.argv[2],w=F.start(seed,'loop'),all=()=>w.basins.flatMap(p=>p.cells)
const hunters=all().filter(c=>c.hunter)
const rows=hunters.map(c=>({id:c.id,style:A.names[c.arms.style],start:c.e,ticks:0,lit:0,lure:0,lureNear:0}))
const act=A.act
A.act=function(p,c,a,danger){
 const result=act(p,c,a,danger)
 const r=rows[hunters.indexOf(c)]
 if(r){
  r.ticks++
  r.lit+=+A.lit(c)
  if(a.behavior==='Luring'){
   r.lure++
   if(p.cells.some(g=>!g.hunter&&Math.hypot(g.x-c.x,g.y-c.y,g.z-c.z)<88+72*c.arms.power))r.lureNear++
  }
 }
 return result
}
for(let t=0;t<600;t++)T.advance(w)
for(const [i,r] of rows.entries()){
 const c=hunters[i]
 Object.assign(r,{alive:all().includes(c),end:c.e,meals:c.diet100.meals,updates:c.hunt90.updates})
}
console.log(JSON.stringify({seed,rows}))
