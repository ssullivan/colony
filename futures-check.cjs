'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const Pond=require('./pond'),F=require('./frontier'),M=require('./plastic-mind')
const p=F.start('architecture115','motivation','hunters').basins[0]
for(let t=0;t<64;t++)Pond.step(p)
const c=p.cells.find(x=>!x.hunter&&!x.temporal.asleep),m=c.plasticMind
const a=Pond.decide(p,c),q=a.neural113,d=m.future
assert(d.reinforcements>0&&d.plastic.some(Boolean))
assert.equal(q.alternatives.options.length,3)
assert.deepEqual(q.motor,q.alternatives.options[q.alternatives.chosen].motor)
assert(Math.abs(q.alternatives.options.reduce((n,o)=>n+o.prob,0)-1)<1e-10)
assert(q.alternatives.options.every(o=>o.future.length===32&&o.future.every(Number.isFinite)))
assert(!c.workspace&&!c.loop100)
assert.equal(c.temporal.memory.length,48)
const read=twin=>Pond.decide({...p,cells:p.cells.map(x=>x===c?twin:x)},twin)
const motor=b=>b.neural113.motor
const counts={}
for(const [name,change] of Object.entries({
 GRU:x=>x.temporal.memory.fill(.9,0,16),
 SSM:x=>x.temporal.memory.fill(-.9,16),
 clock:x=>{x.temporal.mind.x*=-1;x.temporal.mind.y*=-1},
 context:x=>x.plasticMind.context.fill(.9),
 recurrent:x=>x.plasticMind.memory.fill(-.9)
})){
 const copy=structuredClone(c)
 change(copy)
 const b=read(copy)
 const changed=motor(a).some((x,i)=>x!==motor(b)[i])
 counts[name]=changed
 if(name==='GRU'||name==='SSM')assert.notDeepEqual(a.integration.state,b.integration.state)
}
assert(counts.context&&counts.recurrent)
console.log('Direct motor changes in one v115 decision',counts)
const saved=JSON.stringify(m)
assert.deepEqual(read(c).neural113,q)
assert.equal(JSON.stringify(m),saved)
const stimulus=Array.from({length:12},(_,i)=>i/20)
assert.deepEqual(M.sense(c,a,stimulus).slice(14,26),stimulus)
const twin=structuredClone(c),model=twin.plasticMind
const before=structuredClone(model.future)
model.mode='noReward'
M.commit({...p,t:model.tick+1},twin,a)
assert.equal(model.future.reinforcements,before.reinforcements)
assert.deepEqual(model.future.plastic,before.plastic)
assert.equal(model.future.lessons,before.lessons+1)
const frozen=structuredClone(c)
M.commit({...p,t:m.tick+1,frozen:true},frozen,a)
assert.deepEqual(frozen.plasticMind.future.w,d.w)
assert.deepEqual(frozen.plasticMind.future.plastic,d.plastic)
const child={id:100}
M.hatch(p,child,c)
assert(child.plasticMind.future.plastic.every(x=>x===0))
assert.equal(child.plasticMind.future.pending,null)
assert.equal(child.plasticMind.future.lessons,0)
assert.notDeepEqual(child.plasticMind.genes.affect,m.genes.affect)
const awake=structuredClone(c)
M.commit({...p,t:m.tick+1},awake,{integration:{next:{asleep:true}}})
assert.equal(awake.plasticMind.future.pending,null)
console.log('Three forecasts, sensory indices, isolation, reward control, freezing, birth and sleep passed')
const birth={life100:{seed:42,mode:'inherited'}}
const first={id:1},second={id:2}
M.hatch(birth,first);M.hatch(birth,second)
for(const k of ['motor','branches']){
 const a=first.plasticMind.genes[k],b=second.plasticMind.genes[k]
 assert.deepEqual(a,b);assert.notEqual(a,b)
}
assert.notDeepEqual(first.plasticMind.genes.reward,second.plasticMind.genes.reward)
assert.notEqual(first.plasticMind.future.w,second.plasticMind.future.w)
assert(first.plasticMind.memory.every(x=>!x))
M.hatch(birth,child,first)
assert.notDeepEqual(child.plasticMind.genes.motor,first.plasticMind.genes.motor)
console.log('Independent founding motor copies, unshared motivation and offspring mutations passed')
