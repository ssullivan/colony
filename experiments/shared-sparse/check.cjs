'use strict'
const assert=require('node:assert/strict')
const {isDeepStrictEqual}=require('node:util')
const M=require('../../mushroom'),Passage=require('../../passage')
const {sea}=require('../../inquiry-study.cjs')
const {projector,expand,model,policies,rate}=require('./model.cjs')
const {replay}=require('./run.cjs')
const {seeds,labels,record}=require('./record.cjs')
const numeric=(a,b)=>a-b,sorted=x=>[...x].sort(numeric)
const wiring=M.create(359)
const wires=wiring.wires,wide=expand(wires)
assert.equal(wide.length,2048*6)
assert.equal(wide.slice(0,wires.length),wires)
assert.equal(wide,expand(wires))
for(let i=0;i<wide.length;i+=6){
 const indices=[...wide.slice(i,i+6)].map(v=>(v.charCodeAt(0)-32)%48)
 assert.equal(new Set(indices).size,6)
}
const small=projector(wires,26)
for(const n of [0,1,2,3,4,5,6]){
 const x=Array.from({length:48},(_,j)=>n===0?0:n===1?j%3:Math.sin((j+1)*n))
 assert.deepEqual(sorted(small(x)),sorted(M.predict(wiring,x).code))
 const scores=Array.from({length:2048},(_,i)=>{
  let sum=0
  for(let j=i*6;j<i*6+6;j++){
   const v=wide.charCodeAt(j)-32
   sum+=v<48?x[v]:-x[v-48]
  }
  return {i,sum}
 }).sort((a,b)=>b.sum-a.sum||a.i-b.i)
 for(const k of [26,104])assert.deepEqual(sorted(projector(wide,k)(x)),sorted(scores.slice(0,k).map(r=>r.i)))
}
const x=Array.from({length:48},(_,j)=>Math.cos(j)),cues=x.slice(0,22)
for(const policy of policies.slice(1)){
 const m=model(policy,wires),peer=model(policy,wires)
 const code=m.code({x,cues})
 const saved=structuredClone(code)
 m.code({x:x.slice().reverse(),cues})
 assert.deepEqual(code,saved)
 m.update(code,0,.5)
 assert(Math.abs(m.read(code,0)-rate*.5)<1e-10)
 assert.equal(peer.read(code,0),0)
 for(let k=1;k<labels.length;k++)assert.equal(m.read(code,k),0)
 // Throw away the actual outcome, or replace it with an opposite one.
 // Neither manipulation can affect a prediction up to the due tick.
 const run=y=>replay({wires,frames:[1,2,9,10].map(t=>({x,cues,t,events:[
  {head:0,base:[.5],...(t===1&&y!=null?{end:9,y:[y]}:{})},
  {head:4,base:[.5,.5,.5]}
 ]}))},policy)
 const hot=run(1),cold=run(0),unseen=run(null)
 assert.deepEqual(hot.slice(0,6),cold.slice(0,6))
 assert.deepEqual(hot.slice(0,6),unseen.slice(0,6))
 assert(hot[6].adjusted[0]>.5&&cold[6].adjusted[0]<.5)
 assert.equal(hot[7].adjusted[1],.5)
 assert(hot[7].shared>.5&&cold[7].shared<.5)
 assert.equal(unseen[7].shared,.5)
}
const results=require('./scores.json')
assert.deepEqual(results.map(d=>d.seed),seeds)
for(const row of results){
 assert.deepEqual(Object.keys(row.arms),policies)
 for(const score of Object.values(row.arms)){
  assert.equal(score.loss.length,labels.length)
  score.loss.forEach((loss,i)=>assert(loss>=0&&loss<=row.n[i]))
 }
 assert.equal(row.arms.native.borrowed,row.arms.native.loss[5])
 assert.equal(row.arms.native.shrunk,row.arms.native.loss[5])
}
const seed=seeds[0],n=28,observed=sea(seed,'tap'),control=sea(seed,'tap')
const events=record(seed,n,observed).rows.flatMap(r=>r.frames.flatMap(f=>f.events))
for(let i=0;i<n;i++)Passage.advance(control)
assert(isDeepStrictEqual(observed,control),'Recorder changed the world')
assert(events.some(e=>e.head===0&&e.y))
assert(events.some(e=>e.head===4&&e.y))
assert(events.some(e=>!e.y))
console.log('Shared sparse projection, delayed feedback, transfer, private weights, score shapes and unchanged sea passed')
