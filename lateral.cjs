'use strict'
const assert=require('node:assert/strict')
const L=require('./lateral'),T=require('./lateral-trial'),R=require('./turnover'),N=require('./anemones')
const P=require('./pond'),Travel=require('./passage'),{create}=require('./personal-study.cjs')
const w=create('delta'),p=w.basins[0],c=p.cells.find(o=>o.id===32)
const snapshot=JSON.stringify(w)
const g=T.group(p,c),[specific,shared,fixed]=g
const initial=T.probe(specific,1)
assert(initial.fired&&initial.projection>0)
assert.deepEqual(initial,T.probe(specific,0))
const repeat=()=>g.map(q=>T.present(q,1))
assert.deepEqual(repeat().map(r=>r.fired),[true,true,true])
repeat();repeat()
const snap=g.map(q=>T.probe(q,1)),surge=g.map(q=>T.probe(q,0))
assert.deepEqual(snap.map(r=>r.fired),[false,false,true])
assert.deepEqual(surge.map(r=>r.fired),[true,false,true])
assert(snap[0].projection<surge[0].projection&&snap[0].signal<initial.signal)
assert.deepEqual(T.probe(fixed,1),initial)
const resting=structuredClone(g)
T.wait(resting)
assert(T.probe(resting[0],1).fired)
const trained=structuredClone(specific)
assert(T.present(specific,1,true).hurt)
assert(T.probe(specific,1).fired)
assert.equal(T.probe(trained,1).fired,false)
assert(JSON.stringify(w)===snapshot)
for(const key of ['frozen','reinforce','memory']){
 const tank=structuredClone(trained)
 tank[key]=key==='frozen'
 const m=tank.cells[0].lateral,old=JSON.stringify(m.filters)
 const r=T.present(tank,1)
 if(key==='memory'){
  assert.equal(r.signal,r.amp)
  assert(m.filters.every(f=>!f.strength))
 }else assert.equal(JSON.stringify(m.filters),old)
}
// A one-stroke pressure signal in body coordinates, with no source ID.
const q=T.tank(p,c,'adaptive'),listener=q.cells[0],m=listener.lateral
listener.x=954
L.deliver(q,{x:5,y:100,z:60},5,1)
assert.deepEqual(m.pulse,{amp:.75,band:1,front:1,side:0,down:0})
L.deliver(q,{x:940,y:100,z:60},5,.2)
assert.equal(m.pulse.front,1)
m.pulse=null
listener.x=100
L.deliver(q,{x:101,y:100,z:120},5,1)
assert.equal(m.pulse,null)
L.deliver(q,{x:100,y:91,z:60},5,1)
const r=L.read(q,listener,Array(24).fill(0))
assert.equal(r.side,-1)
const action=()=>({integration:{next:{asleep:false},sky:{}},turn:0,thrust:.5,dive:0})
for(const stop of [{withdraw:true},{rest:true},{alarm:{}},{relay:true},{face:{near:true}},{contact:{ascent:true}},
 {integration:{next:{asleep:true}}},{integration:{next:{},sky:{hazard:true}}}]){
 const a={...action(),...stop}
 L.reflex(q,listener,a,r)
 assert(!a.startled)
}
const a=action()
L.reflex(q,listener,a,r)
assert(a.startled&&a.turn>0)
L.commit(q,listener,a)
assert(!m.pulse&&m.flinches===1&&listener.pain.levels.every(x=>!x))
const blocked=action()
L.reflex(q,listener,blocked,r)
assert(!blocked.startled)
// Geometry checks, simultaneous stimuli, and inheritance.
const wall=require('./ledges').layout('shelter')[0]
q.ledges={walls:[wall]}
Object.assign(listener,{x:wall.x-18,y:wall.y,z:160})
L.deliver(q,{x:wall.x+18,y:wall.y,z:160},17,1.5)
assert.equal(m.pulse,null)
const child={id:8001}
L.hatch(q,child,listener)
assert(child.lateral.genes.every((x,i)=>Math.abs(x-m.genes[i])<=.14&&x>=0&&x<=1))
assert(child.lateral.filters.every(f=>!f.strength))
assert.notEqual(child.lateral.filters,m.filters)
L.enable(w)
assert.deepEqual(L.traits(c),L.traits(specific.cells[0]))
require('./thickets').plant(N.enable(w,'faces'));R.cycle(w)
for(let i=0;i<80;i++)Travel.advance(w)
const swimmers=w.basins.flatMap(b=>b.cells)
assert(swimmers.some(v=>v.lateral.flinches)&&swimmers.some(v=>v.lateral.muted))
assert(swimmers.filter(v=>v.hunter).every(v=>!v.lateral.felt))
let live
for(let i=0;i<30&&!live;i++){
 Travel.advance(w)
 live=w.basins.flatMap(b=>b.cells).find(v=>v.lateral.pulse)
}
assert(live)
const before=JSON.stringify(w)
const basin=w.basins.find(b=>b.cells.includes(live))
const actual=P.decide(basin,live)
assert.deepEqual(P.decide(basin,live),actual)
assert(JSON.stringify(w)===before)
const muted=structuredClone(live)
muted.lateral.pulse=null
const silent=P.decide(basin,muted)
assert.notDeepEqual(silent.nerves,actual.nerves)
assert.notDeepEqual(silent.deep.outputs,actual.deep.outputs)
const saved=JSON.parse(before)
for(let i=0;i<20;i++){Travel.advance(w);Travel.advance(saved)}
assert(JSON.stringify(w)===JSON.stringify(saved))
L.enable(w,'shared')
assert(w.basins.every(b=>b.cells.every(o=>o.lateral.filters.every(f=>!f.strength))))
console.log('Habituation, recovery, pairing, occlusion, sensory wiring, priorities, inheritance, pure decision and JSON replay passed')
