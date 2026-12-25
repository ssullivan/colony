'use strict'
// All forecasts score the very same observations. Probe the next
// decision on copies after every 32nd stroke without redirecting the sea.
const {setup}=require('../../fitness-study.cjs')
const A=require('./memory'),P=require('../../pond'),assert=require('node:assert/strict')
const seeds=Array.from({length:12},(_,i)=>'seven-cues-'+(i+1))
const ticks=384
function probe(p,c,m,j){
 const sample={...c,fly:{...c.fly,association:{...m,brains:[m.brains[j]],body:pick(m.body),call:pick(m.call)}}}
 function pick(q){return q&&{...q,blocks:[q.blocks[j]]}}
 // Vision skips the caller by object identity. A detached copy must
 // replace the original in the population or it would perceive itself.
 const pool={...p,cells:p.cells.map(o=>o===c?sample:o),fly:{...p.fly,association:m.brains[j].n}}
 return P.decide(pool,sample)
}
function run(seed){
 const w=setup(seed),lab=A.create(),probes={awake:0,changes:[0,0],totalShift:[0,0]}
 for(let t=1;t<=ticks;t++){
  lab.advance(w)
  if(t%32)continue
  for(const p of w.basins)for(const c of p.cells){
   const m=lab.inspect(c)
   if(!m?.body)continue
   const normal=P.decide(p,c)
   if(normal.integration.next.asleep)continue
   probes.awake++
   for(let j=0;j<2;j++){
    const action=probe(p,c,m,j)
    const shift=Math.max(...['turn','thrust','dive'].map(k=>Math.abs(action[k]-normal[k])))
    assert(Number.isFinite(shift))
    probes.changes[j]+=+(shift>=.001)
    probes.totalShift[j]+=shift
   }
  }
 }
 return {seed,ticks,matchedPeers:true,...lab.scores,probes}
}
if(require.main===module){
 const seed=seeds[Number(process.argv[2])-1]
 assert(seed)
 console.log(JSON.stringify(run(seed)))
}
module.exports={run,seeds,ticks}
