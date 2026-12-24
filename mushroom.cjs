'use strict'
const assert=require('node:assert/strict')
const M=require('./mushroom')
const restore=m=>JSON.parse(JSON.stringify(m))
const same=assert.deepEqual
const close=(a,b)=>assert(Math.abs(a-b)<1e-12)
const input=t=>Array.from({length:M.width},(_,i)=>Math.sin(i*11+t)*Math.cos(i*13-t))
const m=M.create(37)
const blank=restore(m)
assert.equal(M.winners,26)
same(M.create(37),m)
assert.notEqual(M.create(38).wires,m.wires)
function inspect(brain){
 assert.equal(brain.wires.length,M.fan*M.units)
 const population=new Set()
 for(let k=0;k<M.units;k++){
  const links=M.links(brain,k)
  same(links.length,6)
  same(new Set(links.map(([i])=>i)).size,6)
  for(const [i,sign] of links){
   assert(Number.isInteger(i)&&i>=0&&i<M.width&&Math.abs(sign)===1)
   population.add(i)
  }
 }
 assert.equal(population.size,48)
}
inspect(m)
// Check the hot path against a full sort, including exact ties.
for(const x of [Array(48).fill(0),Array(48).fill(1),...Array.from({length:16},(_,i)=>input(i))]){
 const scored=Array.from({length:512},(_,i)=>({
  i,score:M.links(m,i).reduce((n,[j,s])=>n+s*x[j],0)
 }))
 scored.sort((a,b)=>b.score-a.score||a.i-b.i)
 const expected=scored.slice(0,26).map(q=>q.i)
 const prediction=M.predict(m,x)
 same(prediction.code,expected)
 same(prediction.risk,[.5,.5,.5])
 same(M.predict(m,Float64Array.from(x)),prediction)
}
same(m,blank)
const x=input(7),bite=M.predict(m,x),ticket=restore(bite)
// Later inference and changing sensations must not overwrite the ticket.
const other=M.predict(m,x.map(v=>-v))
same(bite,ticket)
assert(!other.code.some(i=>bite.code.includes(i)))
same(M.learn(m,bite.code,1,true,0),.5)
same(m,blank)
same(M.learn(m,bite.code,1,true),.5)
same(m.samples,[0,1,0])
const touched=m.weights.flatMap((v,i)=>v?[i]:[])
same(touched,bite.code.map(i=>i+M.units).sort((a,b)=>a-b))
const risk=M.predict(m,x).risk
same(risk[0],.5);same(risk[2],.5)
close(risk[1],1/(1+Math.exp(-.8)))
same(M.predict(m,x.map(v=>-v)).risk,other.risk)
same(M.learn(m,bite.code,1,false,.25),risk[1])
same(m.samples,[0,1.25,0])
close(M.predict(m,x).risk[1],1/(1+Math.exp(-.8+.4*risk[1])))
same(bite,ticket)
// Inherited structure and acquired weights are separate.
const trained=restore(m),child=M.create(16,m)
same(M.create(16,trained),child)
same(m,trained);inspect(child)
same(child.samples,[0,0,0])
same(child.weights,blank.weights)
const changed=Array.from(child.wires,(ch,i)=>ch!==m.wires[i]?Math.floor(i/6):-1).filter(i=>i>=0)
assert.equal(changed.length,16)
assert.equal(new Set(changed).size,16)
M.learn(child,M.predict(child,x).code,2,1)
same(m,trained)
// Both save formats must keep exactly the same predictions and next update.
for(const copy of [restore(m),structuredClone(m)]){
 same(M.predict(copy,x),M.predict(m,x))
 M.learn(copy,bite.code,2,0)
 const ref=restore(m)
 M.learn(ref,bite.code,2,0)
 same(copy,ref)
}
for(const call of [
 ()=>M.learn(m,bite.code,3,true),
 ()=>M.learn(m,bite.code,0,1,NaN),
 ()=>M.learn(m,bite.code,0,NaN),
 ()=>M.learn(m,[...bite.code.slice(1),-1],0,1),
 ()=>M.learn(m,Array(26).fill(0),0,1),
 ()=>M.predict(m,x.slice(1)),
 ()=>M.predict(m,Array(48).fill(NaN))
])assert.throws(call,RangeError)
same(m,trained)
for(let j=0;j<500;j++){
 M.learn(m,bite.code,0,true)
 M.learn(m,bite.code,2,false)
}
assert(m.weights.every(w=>Math.abs(w)<=4))
close(M.predict(m,x).risk[0],1/(1+Math.exp(-4)))
close(M.predict(m,x).risk[2],1/(1+Math.exp(4)))
M.clear(m)
same(m,blank)
console.log('Expansion, sparse updates, delayed credit, inheritance, save round trips and clearing passed')

// Small synthetic kernel check. Excludes sensing, routing and digestion.
if(process.argv.includes('--bench')){
 const brain=M.create(62)
 const series=Array.from({length:256},(_,i)=>input(i))
 const codes=series.map(x=>M.predict(brain,x).code)
 function measure(f){
  const runs=[]
  for(let b=0;b<11;b++){
   const start=performance.now()
   for(let j=0;j<1024;j++)f(j%256)
   if(b>=2)runs.push((performance.now()-start)*1000/1024)
  }
  return +runs.sort((a,b)=>a-b)[4].toFixed(3)
 }
 const bytes=()=>Buffer.byteLength(JSON.stringify(brain))
 const blankBytes=bytes()
 console.log({
  predictUs:measure(j=>M.predict(brain,series[j])),
  learnUs:measure(j=>M.learn(brain,codes[j],j%3,j%2)),
  blankBytes,trainedBytes:bytes()
 })
}
