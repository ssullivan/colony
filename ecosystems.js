'use strict'

const Ecosystems=(()=>{
 const sim=typeof module==='undefined'?{pond,step}:require('./pond.js')
 function create(seed,regime,cost=1,repeat=0,variants=true,adapt=false){
  const pool=sim.pond(repeat?seed+'-'+repeat:seed,true,'mixed',regime,variants,adapt)
  pool.cost=cost
  pool.stats=[0,1].map(()=>({ticks:0,births:0,intake:0}))
  // One copy of each body, position and ancestral controller per group.
  // Counterbalance which twin gets the first chance at a contested pellet.
  for(let i=0;i<pool.cells.length;i+=2){
   const deep=pool.cells[i],classic=pool.cells[i+1]
   const {x,y,a,e,g,brain}=deep
   Object.assign(classic,{x,y,a,e,g:g.slice(),brain:brain.slice()})
   pool.origins[classic.id].brain=classic.brain
   if(adapt)pool.origins[classic.id].rule=classic.rule=deep.rule
   if((i/2+repeat)%2)[pool.cells[i],pool.cells[i+1]]=[classic,deep]
  }
  return pool
 }
 function report(pool){
  return pool.stats.map((s,i)=>{
   const group=pool.cells.filter(c=>+!!c.deep===i)
   return {...s,n:group.length,founders:group.filter(c=>!c.gen).length,
    links:group.reduce((sum,c)=>sum+120+(c.build?.edges||0),0)}
  })
 }
 function advance(pool,end){
  while(pool.t<end&&pool.cells.length)sim.step(pool)
  return report(pool)
 }
 return {create,report,advance}
})()
if(typeof module!=='undefined')module.exports=Ecosystems
