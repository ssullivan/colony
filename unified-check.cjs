'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),Web=require('./food-web'),Mind=require('./plastic-mind')
const R=require('./rivals'),I=require('./intercept'),Patient=require('./patient')
const w=R.shared(I.enable(Patient.enable(F.start('unified-check'),'learn','learn'),108))
const p=w.basins[0],copy=structuredClone
assert(p.cells.some(c=>c.hunter)&&p.cells.some(c=>!c.hunter))
const motor=a=>[a.turn,a.thrust,a.dive,a.pitch,a.bank]
let strokes=0,long=0,rests=0
for(let i=0;i<88;i++)P.step(p,(pool,c,a)=>{
 const q=a.neural113,r=q.record
 strokes++
 assert.equal(c.temporal.memory.length,48)
 assert.equal(new Set(q.scene.s.winners).size,104)
 assert(q.scene.s.winners.every(i=>i<2048))
 assert(q.scene.s.winners.some(i=>i>=1536))
 assert.equal(q.scene.slots.length,256)
 assert(Math.abs(q.scene.space.mass.reduce((s,v)=>s+v,0)-1)<1e-10)
 assert(r.rounds.length>=1&&r.rounds.length<=4)
 assert.deepEqual(motor(a),q.motor)
 assert(q.motor.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
 assert(!a.policy&&!a.pursuit&&!a.withdraw&&!a.imaging&&!a.hunt90)
 if(a.rest){
  rests++
  assert(!q.alternatives&&!a.victim&&a.meal<0&&q.motor.every(v=>v===0))
 }else{
  const {options,chosen}=q.alternatives
  assert.deepEqual(q.motor,options[chosen].motor)
  assert.equal(options.length,3)
  if(r.rounds.length>1){
   assert.equal(r.rounds[0].feedback.length,32)
   long++
  }
 }
})
assert(long&&rests&&strokes>400)
assert(Math.abs(Web.audit(p).error)<1e-5)
console.log({strokes,long,rests})
for(const hunter of [true,false]){
 const c=p.cells.find(c=>!!c.hunter===hunter),m=c.plasticMind,u=m.unified
 assert.equal(m.mode,'unified')
 assert.equal(m.genes.wires.length,2048*6)
 assert(m.heads.every(h=>h.n>0))
 assert(m.lessons&&u.lessons&&u.w.some(Boolean))
 assert.notDeepEqual(u.queries,m.genes.keys)
 assert.notDeepEqual(u.projections[1],m.genes.GRU)
 assert(m.adapters.some((v,j)=>j>=64&&j<128&&v!==0))
 assert.equal(m.heads[3].delay,64)
 assert(m.queue.length<=16)
 const before=JSON.stringify(c)
 const a=P.decide(p,c)
 assert.deepEqual(P.decide(p,c),a)
 assert.equal(JSON.stringify(c),before)
 const trial=(alter,opts={})=>{
  const twin=copy(c),b=twin.plasticMind
  // Clamp only the sleep switch so every twin can send a fin command.
  b.genes.effectors.fill(0,5*17,6*17)
  b.genes.effectors.fill(0,7*17)
  b.genes.effectors[8*17-1]=1
  alter?.(twin,b)
  return P.decide({...p,...opts,cells:p.cells.map(f=>f===c?twin:f)},twin)
 }
 const base=trial()
 assert(!base.rest)
 for(const [name,alter] of Object.entries({
  GRU:t=>t.temporal.memory.fill(.8,0,16),
  SSM:t=>t.temporal.memory.fill(-.8,16),
  sparse:(t,b)=>b.unified.w.fill(.8),
  learnedSparse:(t,b)=>b.unified.w.fill(0),
  workspace:(t,b)=>b.slots.fill(-.7),
  transformer:(t,b)=>b.genes.base.fill(0),
  adapters:(t,b)=>b.adapters.fill(0)
 })){
  const other=trial(alter)
  assert.notDeepEqual(other.neural113.record.z,base.neural113.record.z,name)
  assert.notDeepEqual(motor(other),motor(base),name)
 }
 const again=trial((t,b)=>{b.stop.fill(0);b.stop[32]=100})
 const once=trial((t,b)=>{b.stop.fill(0);b.stop[32]=100},{passLimit:1})
 assert.equal(again.neural113.record.rounds.length,4)
 assert.deepEqual(again.neural113.record.rounds[0].motor,once.neural113.motor)
 assert.notDeepEqual(motor(again),motor(once))
 const untouched=trial(t=>{
  t.temporal.mind.forecast=100
  t.morph100.preference.fill(99)
  if(t.diet100)t.diet100.w.fill(-100)
  t.brain.fill(100)
 })
 assert.deepEqual(motor(base),motor(untouched))
 const frozen=copy(c),f=frozen.plasticMind
 Mind.commit({...p,t:p.t+1,frozen:true},frozen,a)
 for(const key of ['w','projections','queries','gates'])assert.deepEqual(f.unified[key],u[key])
 assert.deepEqual(f.adapters,m.adapters)
 Mind.commit({...p,memory:false},frozen,a)
 assert(!f.unified.w.some(Boolean)&&!f.unified.pending&&!f.future.pending)
 assert.equal(JSON.stringify(c),before)
 console.log(hunter?'Hunter':'Grazer','all pathway interventions reached the motor command')
}
// Isolated probe. Move an object up to the jaw, then vary only neural
// effector biases. Neither distress nor pain may overwrite the fin command.
const c=copy(p.cells.find(c=>!c.hunter)),g=c.plasticMind.genes
const pool={...p,cells:[c],food:[{x:c.x,y:c.y,z:c.z,kind:0}]}
g.effectors.fill(0);g.effectors[135]=1
g.fins.fill(0);g.branches.fill(0)
for(const [j,v] of [.3,-.5,.4,-.6,.7].entries()){
 g.fins[17*j+16]=v
 g.branches[17*j+16]=g.branches[17*(j+5)+16]=v
}
c.body.distress=1;c.pain.levels.fill(1)
const closed=P.decide(pool,c)
assert.equal(closed.meal,-1)
assert.deepEqual(motor(closed),[.3,-.5,.4,-.6,.7].map(Math.tanh))
g.effectors[16]=1
assert.equal(P.decide(pool,c).meal,0)
pool.food[0].hunter=true;pool.food[0].kind=2
assert.deepEqual(P.decide(pool,c).neural113.raw,closed.neural113.raw)
const parent=p.cells[0]
parent.due=p.t+1
P.step(p)
const young=p.cells.find(x=>x.parent===parent.id)
assert(young&&young.bank)
const b=young.plasticMind
assert.equal(b.mode,'unified')
assert(!b.unified.w.some(Boolean)&&!b.unified.pending&&b.future.lessons===0)
assert(!young.temporal.memory.some(Boolean)&&!b.slots.some(Boolean))
assert.notDeepEqual(b.genes.base,parent.plasticMind.genes.base)
assert.notEqual(b.genes.wires,parent.plasticMind.genes.wires)
assert.notEqual(b.unified.w,parent.plasticMind.unified.w)
console.log('Neural jaw, signed controls, no emergency override, inheritance and private state passed')
