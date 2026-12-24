const assert=require('node:assert/strict')
const cortex=require('./cortex')
const neurons=require('./neurons')
const {pond,step,setPredation}=require('./pond')
const rng=neurons.rng({geneState:42})
let genome=cortex.create(rng)
const inputs=Array.from({length:12},rng)
const A=cortex.activate
assert.deepEqual(cortex.types.map((_,i)=>A(160+i,0)),[0,0,0,1,0,.5,0,0])
assert.equal(A(166,2),2)
assert.equal(A(166,2,true),1)
assert.equal(A(167,.1),1)
assert.equal(A(161,-1),0)
assert.equal(A(162,1),1/(1+Math.exp(-1)))
assert.equal(A(164,Math.PI/2),1)
assert.equal(A(320,.5),Math.tanh(1))
const seen=new Set(),changes=new Set()
let memory
for(let gen=0;gen<1500;gen++){
 const parent=JSON.stringify(genome)
 const next=cortex.mutate(genome,rng,undefined,rng)
 assert(parent===JSON.stringify(genome))
 genome=next
 changes.add(genome.edit)
 assert.equal(genome.layers.length,genome.functions.length)
 genome.functions.forEach((layer,i)=>{
  assert.equal(layer.length,cortex.width(genome,i))
  for(const code of layer){
   assert((code>>3)>=5&&(code>>3)<=60)
   seen.add(code&7)
  }
 })
 const result=cortex.forward(genome,inputs,memory)
 memory=result.state
 assert(result.activity.flat().every(v=>Math.abs(v)<=3))
 assert(result.outputs.every(v=>Math.abs(v)<=1))
}
assert.equal(seen.size,8)
assert(changes.has('Pruned layer')&&changes.has('Pruned neuron'))
const frozen=cortex.mutate(genome,rng,1)
assert.deepEqual(frozen.functions,genome.functions)
const p=pond('delta',true,'mixed','changing')
assert.equal(p.cohorts[0].all.counts[0],27*65)
setPredation(p,true)
for(let i=0;i<390;i++)step(p)
assert(p.cohorts[1].all.counts.slice(1).some(Boolean))
for(const group of Object.values(p.cohorts)){
 assert.equal(group.all.n,(group.hunter?.n||0)+(group.grazer?.n||0))
 assert.equal(group.all.n,(group.open?.n||0)+(group.cave?.n||0))
}
const clone=JSON.parse(JSON.stringify(p))
for(let i=0;i<120;i++){step(p);step(clone)}
assert(JSON.stringify(p)===JSON.stringify(clone))
console.log('All curves, mutation, clipping, topology alignment, counts and deterministic replay passed')
