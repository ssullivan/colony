'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),M=require('./shared-mind'),B=require('./loop-brain')
const pool=mode=>F.start('delta',mode,'hunters').basins[0]
const p=pool('loop'),observer=pool('bus')
assert.equal(p.cells[0].workspace,undefined)
for(let i=0;i<14;i++){P.step(p);P.step(observer)}
assert(observer.cells.some(c=>c.workspace.samples))
for(const c of observer.cells){
 assert.equal(c.workspace.context,null)
 assert.equal(c.workspace.energy,0)
 delete c.workspace
}
assert.deepEqual(observer.cells,p.cells)
assert.equal(observer.state,p.state)
const sea=pool('reflect'),c=sea.cells[0],m=c.workspace
const initial=structuredClone(m)
for(let i=0;i<8;i++)P.step(sea)
assert.equal(m.samples,0)
assert.deepEqual(m.projections,initial.projections)
for(let i=0;i<32;i++)P.step(sea)
assert(m.samples>0)
for(const key of ['gates','queries','stop','projections','head','bridge'])assert.notDeepEqual(m[key],initial[key],key)
assert.deepEqual(m.block,initial.block)
assert.equal(m.histogram.reduce((a,b)=>a+b),m.updates)
assert.equal(m.context.length,8)
assert.equal(m.block.length,8192)
assert(m.queue.length<=2)
assert(m.histogram.filter(Boolean).length>1)
const expected=m.histogram.reduce((s,n,i)=>s+n*(i+2)*M.price,0)
assert(Math.abs(m.energy-expected)<1e-9)
const nearOne=a=>assert(Math.abs(a.reduce((x,y)=>x+y,0)-1)<1e-9)
nearOne(m.last.mass);nearOne(m.last.reads)
for(const slot of m.queue.at(-1).space.slots)for(const head of slot.heads){
 nearOne(head)
 head.forEach((v,i)=>{if(!m.last.mask[i])assert.equal(v,0)})
}
const before=JSON.stringify(m),a=P.decide(sea,c)
assert.equal(JSON.stringify(m),before)
const raw=M.senses(c,a,Array(10).fill(.3))
assert.deepEqual(raw,M.senses({...c,id:502,x:123,y:30,family:999},a,Array(10).fill(.3)))
assert(raw[3]&&raw[4])
const compare=c=>{
 const targets=[{strength:.64,front:.5,side:.1,z:1,dist:30,taste:.3}]
 B.compare(c,targets,2,c.memory)
 return targets[0].loopBias
}
assert.notEqual(compare(c),compare({...c,workspace:null}))
const params=['projections','bus','concat','single','queries','gates','local','bridge','head','block','stop']
const count=params.reduce((n,k)=>n+m[k].flat().length,0)
assert(count<25000)
const child={id:c.id+1}
M.hatch(sea,child,c)
assert.notDeepEqual(child.workspace.block,m.block)
assert.equal(child.workspace.samples,0)
assert(child.workspace.slots.every(x=>x===0))
const now=Array(10).fill(.25)
for(const mode of Object.keys(M.modes)){
 const v={...c},s={...sea,life100:{...sea.life100,mode}}
 M.hatch(s,v)
 const z=v.workspace
 for(let i=0;i<5;i++){
  const fee=M.launch(z,v,a,now,now,i*4)
  assert.equal(z.slots?.length||0,M.modes[mode]*32)
  assert.equal(!!fee,mode!=='bus')
  if(mode==='reflectOnce')assert.equal(z.last.depth,1)
  if(mode==='reflectSilent')assert.equal(z.context,null)
  const r=z.queue.shift()
  if(mode==='reflectShuffle')assert.notDeepEqual(z.context,r.context)
 }
}
const frozen=pool('reflectFrozen'),v=frozen.cells[0],snap=structuredClone(v.workspace)
for(let i=0;i<20;i++)P.step(frozen)
assert(v.workspace.samples>0)
for(const k of params)assert.deepEqual(v.workspace[k],snap[k])
const other=JSON.parse(JSON.stringify(m))
const same={...c,workspace:other}
M.commit(sea,c,a);M.commit(sea,same,a)
assert.equal(JSON.stringify(c.workspace),JSON.stringify(other))
M.commit(sea,c,{integration:{next:{asleep:true}}})
assert(!m.queue.length&&!m.context&&m.slots.every(x=>!x))
M.commit({...sea,memory:false},c,a)
assert.equal(c.workspace.updates,0)
assert.deepEqual(c.workspace.projections,initial.projections)
console.log('Shadow equivalence, delay, source masks, private learning, depth, context, controls, replay and reset passed.',count,'parameters')
