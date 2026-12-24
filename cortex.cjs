const assert=require('node:assert/strict')
const core=require('./cortex')
const plastic=require('./plasticity')
const research=require('./research')
const {pond,step,decide,trial,introduce,setPredation}=require('./pond')
const {run,modes}=require('./trials')
let seed=1
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const genes=core.create(rng)
const input=Array.from({length:12},rng)
const first=core.forward(genes,input)
assert.deepEqual(first.activity.map(a=>a.length),[12,24,16,12,8,5])
assert(first.update.concat(first.reset).every(v=>v>0&&v<1))
assert.notDeepEqual(first.outputs,core.forward(genes,input,first.state).outputs)
const muted=core.forward(genes,input,null,{layer:1,unit:2})
assert.equal(muted.state[2],0)
assert.notDeepEqual(muted.outputs,first.outputs)
let net=genes
const changes=new Set()
for(let i=0;i<2500;i++){
 net=core.mutate(net,rng)
 changes.add(net.edit)
 assert(net.layers.length>=5&&net.layers.length<=7)
 for(let l=0;l<net.layers.length;l++){
  for(const r of net.layers[l]){
   for(let j=1;j<r.length;j+=2){
    if(r[j]<0)assert(l===1&&r[j]>=-16)
    else assert(r[j]<core.width(net,l-1))
   }
  }
 }
 assert(core.forward(net,input).outputs.every(Number.isFinite))
}
for(const change of ['Inserted layer','Pruned layer','Added feedback','Added connection','Pruned connection','Added neuron','Pruned neuron'])assert(changes.has(change))
console.log('Structural mutations passed',changes.size)
const trained={learned:plastic.init()}
const a={inputs:input,deep:first,rewardOn:true,gain:-.2,turn:0,thrust:1,
 policy:{chosen:1,probs:Array(6).fill(1/6)}}
plastic.feedback({forecast:true,reinforce:true},trained,a)
plastic.finish(trained,a)
assert(trained.learned.actor[14]>0&&trained.learned.actor[0]<0)
assert.equal(trained.pending,null)
assert.equal(trained.learned.td,1)
const p=pond('tide',true,'mixed')
assert.equal(p.cells.filter(c=>c.deep).length,27)
const paired=structuredClone(p)
setPredation(paired,true)
assert(paired.cells.some(c=>c.hunter&&c.deep))
assert(paired.cells.some(c=>c.hunter&&!c.deep))
const c=p.cells[0]
const before=JSON.stringify(p)
research.cue(c)
const res=run(c.brain,modes.at(-1)[1],{deep:c.deep,moving:true})
assert.equal(JSON.stringify(p),before)
assert.equal(trial(c.brain,null,c.deep),c.score)
assert(res.hits>=0&&res.hits<=12)
const orig=structuredClone(c.deep)
p.cells.length=1
p.food=[]
p.supply=0
c.e=128
step(p)
const child=p.cells[1]
assert.deepEqual(orig,c.deep)
assert.notDeepEqual(c.deep,child.deep)
assert(!child.gated&&!child.learned&&!child.experience)
const lab=pond('learn',true,'deep')
lab.cells.length=1
const animal=lab.cells[0]
lab.supply=0
lab.currents=false
for(let i=0;i<75;i++){
 lab.food=[{x:animal.x,y:animal.y}]
 step(lab)
 lab.cells.length=1
}
const L=animal.learned
for(const weights of [L.actor,L.critic,L.model])assert(weights.some(w=>w!==0)&&weights.every(Number.isFinite))
assert(plastic.predict(L,decide(lab,animal),0,.5).every(Number.isFinite))
assert.equal(L.steps,74)
const free=structuredClone(lab)
free.cost=0
step(free);step(lab)
assert(Math.abs(free.cells[0].e-lab.cells[0].e-animal.build.cost)<1e-8)
const old=pond('old',true)
for(let i=0;i<80;i++)step(old)
introduce(old,'mixed')
for(const s of old.cells)assert.equal(!!s.deep,!!old.origins[s.root].deep)
setPredation(old,true)
for(let i=0;i<60;i++)step(old)
const restored=JSON.parse(JSON.stringify(old))
for(let i=0;i<60;i++){step(old);step(restored)}
assert(JSON.stringify(old)===JSON.stringify(restored))
console.log('Gates, silencing, learning heads, energy cost, migration and replay passed')
