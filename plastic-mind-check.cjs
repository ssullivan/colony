'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const B=require('./plastic-block'),M=require('./plastic-mind'),F=require('./frontier'),P=require('./pond')
let seed=37
const draw=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const random=n=>Array.from({length:n},()=>.25*(draw()-draw()))
const weights=random(B.count),base=random(B.baseSize),input=random(3*32),upstream=random(input.length)
function run(tape){
 const x=Float64Array.from(input),g=B.merge(base,weights)
 for(let i=0;i<3;i++)B.pass(x,g,tape)
 return x.reduce((s,v,i)=>s+upstream[i]*v,0)
}
const tape=[]
assert.equal(run(tape),run())
const {dx,dw}=B.gradient(tape,upstream,B.merge(base,weights),weights)
function check(a,i,expected){
 const value=a[i],epsilon=1e-6
 a[i]=value+epsilon
 const above=run()
 a[i]=value-epsilon
 const below=run()
 a[i]=value
 const numeric=(above-below)/(2*epsilon)
 assert(Math.abs(numeric-expected)<1e-7*(1+Math.abs(expected)),[i,numeric,expected].join(' '))
}
for(const {left,right,a,b} of B.layers)for(const i of [left,left+a+1,right,right+2*b-1])check(weights,i,dw[i])
for(const i of [0,13,38,95])check(input,i,dx[i])
console.log('Numerical gradient checks passed for inputs and both factors of all six projections across three passes')

function test(mode){
 const p={memory:true,reinforce:true,forecast:true,life100:{seed:901,mode}},c={id:4,age:0,e:120}
 M.hatch(p,c)
 const m=c.plasticMind,initial=structuredClone(m)
 const action=t=>({integration:{next:{asleep:false}},neural113:{
  raw:Array.from({length:32},(_,k)=>Math.sin((t+k)*.03)),
  state:Array.from({length:16},(_,k)=>Math.cos((t+k)*.02)),motor:[0,.3,0,0,0]}})
 const a=action(0)
 for(let t=0;t<=144;t++){
  p.t=c.age=t
  M.commit(p,c,t?action(t):a)
  for(const h of m.heads){
   assert.equal(h.n,t<h.delay?0:1+Math.floor((t-h.delay)/4))
   if(h.last){
    assert.equal(h.last.actual[0],action(h.last.start+h.delay).neural113.raw[0])
    assert(Number.isFinite(h.error))
   }
  }
  if(t===0){
   const job=m.queue[0],z=M.tokens(m,job)
   const other={...job,query:job.query.slice()}
   other.query[16]=.7
   assert.notDeepEqual(z,M.tokens(m,other))
   assert(job.forecasts.every(v=>v.every(x=>x===0)))
  }
  assert(m.queue.length<=Math.max(...M.modes[mode])/4)
 }
 assert.deepEqual(m.genes,initial.genes)
 assert(m.energy>0&&m.lessons>0)
 assert.notDeepEqual(m.query,initial.query)
 assert.notDeepEqual(m.embed,initial.embed)
 assert.notDeepEqual(m.gates,initial.gates)
 assert.notDeepEqual(m.stop,initial.stop)
 if(mode==='worldFixed')assert.deepEqual(m.adapters,initial.adapters)
 else for(const {left,right,a,b} of B.layers){
  assert.notDeepEqual(m.adapters.slice(left,left+2*a),initial.adapters.slice(left,left+2*a))
  assert(m.adapters.slice(right,right+2*b).some(x=>Math.abs(x)>1e-12))
 }
 const child={id:14}
 M.hatch(p,child,c)
 assert.equal(child.plasticMind.samples,0)
 assert.notDeepEqual(child.plasticMind.genes.base,m.genes.base)
 for(const {right,b} of B.layers)assert(child.plasticMind.adapters.slice(right,right+2*b).every(x=>x===0))
 const copy=JSON.parse(JSON.stringify(c))
 for(let t=145;t<158;t++){
  p.t=copy.age=c.age=t
  M.commit(p,c,action(t));M.commit(p,copy,action(t))
 }
 assert.equal(JSON.stringify(m),JSON.stringify(copy.plasticMind))
 const snapshot=structuredClone(m)
 p.frozen=true
 for(let t=158;t<180;t++){
  p.t=c.age=t;M.commit(p,c,action(t))
 }
 for(const k of ['query','embed','gates','adapters','stop'])assert.deepEqual(m[k],snapshot[k])
 m.heads.forEach((h,i)=>assert.deepEqual(h.w,snapshot.heads[i].w))
 M.commit({...p,t:180},c,{integration:{next:{asleep:true}}})
 assert.equal(m.queue.length,0)
 assert(m.context.every(x=>x===0))
 M.commit({...p,t:181,memory:false},c,action(181))
 assert.deepEqual(m.adapters,initial.adapters)
 assert.equal(m.samples,0)
 assert.deepEqual(m.genes,initial.genes)
}
// Unified uses a live pre-action workspace tape, exercised in unified-check.cjs.
for(const mode of Object.keys(M.modes))if(mode!=='unified')test(mode)
console.log('Delayed targets, action conditioning, learning, inheritance, frozen controls, sleep, erasure and deterministic replay passed')

const pool=F.start('delta','world','hunters').basins[0]
for(let t=0;t<80;t++)P.step(pool)
for(const c of pool.cells){
 const m=c.plasticMind
 assert(Number.isFinite(c.e+c.x+c.y+c.z))
 const prior=JSON.stringify(m),a=P.decide(pool,c)
 assert.equal(a.neural113.raw.length,32)
 assert.equal(a.neural113.voice.length,11)
 assert.equal(JSON.stringify(m),prior)
 assert.equal(c.personal.samples,0)
 assert.equal(c.personal.queue.length,0)
 assert(!a.pursuit&&!a.imaging&&!a.deliberation)
 if(a.integration.next.asleep)continue
 const twin=structuredClone(c)
 twin.personal.queue.push({value:Array(10).fill(100)})
 twin.morph100.preference.fill(10)
 twin.temporal.mind.forecast=99
 // Replace the swimmer in place so the clone cannot see its original
 // as an extra neighbour at zero distance.
 const b=P.decide({...pool,cells:pool.cells.map(other=>other===c?twin:other)},twin)
 assert.deepEqual(a.neural113,b.neural113)
 assert.deepEqual([a.turn,a.thrust,a.dive,a.pitch,a.bank],a.neural113.motor)
 assert.equal(a.emit.length,6)
 assert(m.heads[0].n>0)
}
console.log('Live pond, neural movement and signals, observer purity and isolation from handcrafted forecasts passed')
