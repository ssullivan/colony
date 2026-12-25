'use strict'
// Follow the same founders in two 300-tick windows. All predictions are
// passive. Score before learning and pair on the exact same outcomes.
const {seeds,end}=require('./living-reef-study.cjs')
const {setup}=require('./fitness-study.cjs'),R=require('./living-reef')
const A=require('./experiments/live-sparse/memory'),P=require('./pond')
const assert=require('node:assert/strict')
const sample=[1,2,10,11]
function follow(i){
 assert(sample.includes(i))
 const seed=seeds[i-1],p=R.enable(setup(seed)).basins[0]
 const lab=A.create([2048])
 const empty=()=>[0,3].map(()=>({n:0,events:0,history:0,simple:0,sparse:0}))
 const records=new Map(p.cells.filter(c=>!c.hunter).map(c=>[c,[empty(),empty()]]))
 function tap(pool,c,a){
  const record=records.get(c)
  if(!record)return
  const m=lab.inspect(c),q=m?.body
  const prior=m?.offset.slice()
  lab.observe(pool,c,a)
  if(!q||p.t!==q.t+8||m.lastLesson[0]?.t!==q.t)return
  if(p.t>300&&q.t<=end-300)return
  for(const [j,k] of [0,3].entries()){
   const s=record[+(p.t>300)][j],v=m.lastLesson[k]
   s.n++;s.events+=v.y
   s.history+=(v.y-v.base)**2
   s.simple+=(v.y-Math.max(0,Math.min(1,v.base+prior[k])))**2
   s.sparse+=(v.y-v.weighted[0])**2
  }
 }
 while(p.t<end)P.step(p,tap)
 const paired=p.cells.filter(c=>records.has(c)).map(c=>records.get(c))
 assert(paired.every(r=>r[0][0].n&&r[1][0].n))
 const windows=[empty(),empty()]
 for(const r of paired)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
  const out=windows[j][k]
  for(const name in out)out[name]+=r[j][k][name]
 }
 return {seed,survivors:paired.length,windows}
}
if(require.main===module)console.log(JSON.stringify(follow(+process.argv[2])))
module.exports={sample,follow}
