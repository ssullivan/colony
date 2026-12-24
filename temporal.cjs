'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),lab=require('./time-trial')
const pool=T.create(),dark=T.create('lagoon',false)
assert.deepEqual(pool.cells,dark.cells)
assert.deepEqual(pool.history[0].n,[6,6,6,6,6,6])
assert.equal(T.names.length,6)
const starts=[]
for(let t=0;t<lab.end;t++){
 if(lab.pulse(t)&&!lab.pulse(t-1))starts.push(t)
}
assert.deepEqual(starts,[300,700,1100,1500,2380,2780,3180,3580])
assert.equal(Array.from({length:lab.end},(_,t)=>lab.pulse(t)).filter(Boolean).length,8*65)
for(const t of [1600,1860,1900,1999,2000,2044,2379])assert(!lab.pulse(t))
const input=Array.from({length:12},(_,i)=>Math.cos(i))
let state=235
const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/2**32)
for(const c of pool.cells.slice(0,6)){
 const original=JSON.stringify(c.g)
 let g=c.g,h=c.memory
 for(let i=0;i<5000;i++){
  if(i%100===0)g=T.mutate(g,random)
  const next=T.brain(g,h,input)
  assert.equal(next.out.length,5)
  assert(next.out.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
  assert.equal(next.state.length,T.counts[g.type])
  assert(next.state.every(v=>Number.isFinite(v)&&Math.abs(v)<=3.000001))
  h=next.state
  if(g.type===5)for(let j=0;j<32;j+=2){
   assert.equal(g.ssm[j][0],g.ssm[j+1][0])
   assert.equal(g.ssm[j][7],g.ssm[j+1][7])
   assert(Math.hypot(h[j],h[j+1])<=Math.SQRT2+1e-8)
  }
 }
 assert.equal(T.brain(g,h,input,2).state[2],0)
 assert.equal(original,JSON.stringify(c.g))
 assert.notDeepEqual(c.g,g)
 assert(g.features.some(r=>r[0]!==160))
 assert(c.memory.every(x=>x===0))
}
{
 const g=structuredClone(pool.cells[2].g)
 const start=Array(32).fill(1)
 for(const s of g.ssm)s[2]=0
 const {state}=T.brain(g,start,input)
 assert(state[0]<state[31])
 assert(Math.abs(state[0]-Math.exp(-1/2))<1e-12)
 g.type=3;g.ssm[0][5]=0;g.ssm[0][6]=4
 assert.notEqual(T.brain(g,start,input).state[0],state[0])
}
{
 const g=structuredClone(pool.cells[5].g),h=Array(32).fill(0)
 h[0]=1
 for(const s of g.ssm){s[0]=10;s[7]=2;s[2]=0}
 const next=T.brain(g,h,input).state
 assert(Math.abs(next[0])<1e-12&&next[1]>.99)
 assert.equal(T.brain(g,h,input,1).state[1],0)
}
{
 const snapshot=JSON.stringify(pool),g=pool.cells[4].g
 const result=lab.examine(g,16)
 assert.equal(result.intact.x.length,Math.ceil(lab.end/4))
 assert.equal(result.retention.at(-1).tick,10000)
 assert(result.retention.every(v=>v.rms>=0))
 assert.deepEqual(lab.probe(g,{mute:16,trace:true}),result.control)
 assert.notDeepEqual(lab.probe(g,{blind:true,trace:true}),result.intact)
 assert.equal(snapshot,JSON.stringify(pool))
}
for(let i=0;i<430;i++)T.step(pool)
assert(pool.stats.some(s=>s.sleeping>0))
assert(pool.cells.some(c=>c.replays))
assert(pool.cells.some(c=>c.gen>0))
assert(pool.stats.every(s=>s.exposed>=6&&s.cost>0))
assert(pool.stats.some(s=>s.transitions>0))
const saved=JSON.parse(JSON.stringify(pool))
for(let i=0;i<600;i++){T.step(pool);T.step(saved)}
assert.deepEqual(pool,saved)
assert.equal(pool.stats.reduce((n,s)=>n+s.births,0),pool.serial-36)
assert(pool.cells.length<=36)
const elder=pool.cells[0]
elder.age=14399
T.step(pool)
assert(!pool.cells.includes(elder))
console.log('Six architectures, mutation, stability, oscillation, selective decay, sleep, replay, reproduction, omission, delay, lesions and save restoration passed')
