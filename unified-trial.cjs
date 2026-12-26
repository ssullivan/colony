'use strict'
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),R=require('./rivals'),I=require('./intercept'),P=require('./patient')
const Web=require('./food-web'),assert=require('node:assert/strict')
const seed=process.argv[2]||'unified-open-01',ticks=Number(process.argv[3]||900)
const w=R.shared(I.enable(P.enable(F.start(seed),'learn','learn'),108))
const stats={seed,ticks,strokes:0,active:0,extra:0,switched:0,meals:0,passes:[0,0,0,0],peakImbalance:0}
function observe(p,c,a){
 const q=a.neural113,r=q.record
 stats.strokes++
 stats.passes[r.rounds.length-1]++
 if(a.swallowed)stats.meals++
 if(q.alternatives){
  stats.active++
  if(r.rounds.length>1){
   stats.extra++
   stats.switched+=+(r.rounds[0].choice!==q.alternatives.chosen)
  }
 }
 assert(q.motor.every(Number.isFinite))
}
for(let t=0;t<ticks;t++){
 F.advance(w,observe)
 if((t+1)%100===0)for(const p of w.basins){
  const error=Math.abs(Web.audit(p).error)
  assert(error<1e-5,String(error))
  stats.peakImbalance=Math.max(stats.peakImbalance,error)
 }
}
const live=w.basins.flatMap(p=>p.cells)
console.log(JSON.stringify({...stats,alive:live.length,hunters:live.filter(c=>c.hunter).length,travelers:w.travelers},null,2))
