'use strict'
// Probe one animal per cloned world, leaving its neighbours and emissions
// alone. Read the next receptors before the next movement or learning.
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),R=require('./rivals'),I=require('./intercept'),P=require('./patient')
const Pond=require('./pond'),M=require('./plastic-mind'),D=require('./futures'),L=require('./loop-brain')
const seed=process.argv[2]||'alternatives-0'
const p=R.shared(I.enable(P.enable(F.start(seed,'world','hunters'),'learn','learn'),108)).basins[0]
const minds=new Map(p.cells.map(c=>{
 let s=c.plasticMind.seed
 const draw=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
 return [c.id,{d:D.create(),branches:Array.from({length:170},()=>.6*(draw()-draw()))}]
}))
function issue(a,motor){
 a.neural113.motor=motor
 ;[a.turn,a.thrust,a.dive,a.pitch,a.bank]=motor
}
const training={deposits(){},decision(p,c,a){
 const h=minds.get(c.id),q=a.neural113
 if(!h)return
 if(a.integration.next.asleep){h.pending=null;return}
 if(h.pending)D.train(h.d,h.pending,q.raw)
 const motor=D.propose(h,q)[Math.floor(3*L.coin(c,117))]
 const o=D.forecast(h.d,c.plasticMind.context,q,motor)
 h.pending={x:o.x,raw:q.raw,future:o.future}
 issue(a,motor)
}}
function branch(c,k){
 const w=structuredClone(p),h=minds.get(c.id)
 let result
 const observer={deposits(){},decision(b,v,a){
  if(v.id!==c.id||a.integration.next.asleep)return
  const q=a.neural113
  if(b.t===p.t+1){
   const m=v.plasticMind,motor=D.propose(h,q)[k]
   result={raw:q.raw,motor,change:D.forecast(h.d,m.context,q,motor).future,world:M.preview(m,v,q,motor)}
   issue(a,motor)
  }else if(result)result.y=q.raw
 }}
 Pond.step(w,null,observer);Pond.step(w,null,observer)
 return result
}
const scores={seed,n:0,skipped:0,blind:0,world:0,change:0,shuffle:0}
for(let i=1;i<=320;i++){
 Pond.step(p,null,training)
 if(![160,240,320].includes(i))continue
 for(const c of p.cells){
  const jobs=[0,1,2].map(k=>branch(c,k))
  if(jobs.some(j=>!j?.y)){scores.skipped++;continue}
  assert.deepEqual(jobs[0].raw,jobs[1].raw);assert.deepEqual(jobs[0].raw,jobs[2].raw)
  scores.n++
  // Pair differences remove the common state. A predictor insensitive
  // to the issued motor command always predicts a zero difference.
  for(let k=0;k<3;k++){
   const a=jobs[k],b=jobs[(k+1)%3],z=jobs[(k+2)%3]
   for(let j=0;j<32;j++){
    const dy=a.y[j]-b.y[j]
    scores.blind+=dy**2
    for(const key of ['world','change'])scores[key]+=(a[key][j]-b[key][j]-dy)**2
    scores.shuffle+=(b.change[j]-z.change[j]-dy)**2
   }
  }
 }
}
console.log(JSON.stringify(scores))
