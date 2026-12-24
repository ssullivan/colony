'use strict'
const assert=require('node:assert/strict')
const C=require('./curiosity'),N=require('./anemones'),D=require('./personal-study.cjs')
const T=require('./passage'),P=require('./pond'),K=require('./kelp'),H=require('./habitat')
const w=D.create('tapestry'),p=w.basins[0],c=p.cells.find(c=>!c.hunter)
const old=w.basins.map(b=>b.state)
C.enable(w,'progress');N.enable(w)
assert.deepEqual(w.basins.map(b=>b.state),old)
for(const b of w.basins){
 assert.deepEqual(b.anemones.sting,p.anemones.sting)
 assert.equal(b.anemones.beds.length,240)
 for(const o of b.anemones.beds)assert(H.clear(o,10)&&!H.ledges.resolve(b.ledges,{...o},10))
}
const action=()=>({integration:{sky:{},next:{asleep:false}},range:100,targets:[],meal:-1,turn:.2,view:[{kind:1,front:0,side:55}]})
{
 const m=C.memory()
 for(let i=0;i<50;i++){
  const r=C.forecast(m,i%2)
  C.lesson(m,r,i%2)
  if(i===5)assert(C.interest(m,'progress')>.15)
 }
 assert.equal(C.interest(m,'progress'),0)
 const r=C.forecast(m,1)
 assert(r.gate[1]>.97&&r.value>.98)
 const d=structuredClone(c),q={...p,curiosity:structuredClone(p.curiosity)}
 q.t=1;C.phase(q);C.commit(q,d,action())
 assert.equal(d.curiosity.pending.length,1)
 assert.equal(d.curiosity.models[1].n,0)
 q.t=5;C.phase(q);C.commit(q,d,{...action(),view:[]})
 assert.equal(d.curiosity.models[1].n,0)
 assert.equal(q.curiosity.missed,1)
 q.t=9;C.phase(q);C.commit(q,d,action())
 q.t=13;C.phase(q);C.commit(q,d,action())
 assert.equal(d.curiosity.models[1].n,1)
 const b=q.forest.beds[0]
 assert(Math.abs(C.flow(q,{...b,z:K.crown(b)}))>.51)
 d.curiosity.gene=1
 Object.assign(d.curiosity.models[1],{n:9,gain:.3})
 Object.assign(d.body,{breath:0,hunger:.3,distress:0})
 const a=action()
 C.plan(q,d,a)
 assert(a.investigate&&a.turn>.2)
 for(const guard of [{rest:true},{evade:true},{polyp:{}},{maneuver:0},{alarm:true}]){
  const a={...action(),...guard}
  C.plan(q,d,a)
  assert(!a.investigate)
 }
 const child={id:7004}
 C.hatch(q,child,d)
 assert(child.curiosity.gene>=.88&&!child.curiosity.models.some(m=>m.n))
}
{
 const d=structuredClone(c),neutral=structuredClone(c)
 Object.assign(d,{x:70,y:80,z:45,pitch:0,a:0,yawRate:0})
 Object.assign(d.body,{breath:0,distress:0})
 const o={x:80,y:80,z:45,kind:1,shut:0}
 const q={...p,anemones:{...p.anemones,beds:[o],sting:[1,2]}}
 const a=action(),start=d.e
 N.plan(q,d,a)
 assert(a.polyp)
 q.anemones.sting=[0,3]
 const b=action()
 N.plan(q,d,b)
 assert.deepEqual(a,b)
 q.anemones.sting=[1,2]
 N.contact(q,d,a)
 assert.equal(d.e,start-10)
 assert(d.pain.levels[0]>.8)
 assert.equal(d.anemone.context.pulses,1)
 N.contact(q,d,a)
 assert.equal(d.e,start-10)
 q.t=120
 const refusal=action()
 N.plan(q,d,refusal)
 assert(!refusal.polyp&&refusal.declined)
 o.kind=0
 const safe=action()
 N.plan(q,d,safe)
 assert(safe.polyp)
 N.contact(q,d,safe)
 assert.equal(d.e,start)
 assert.equal(d.anemone.context.pulses,1)
 const risk=(c,k)=>N.recall(c.anemone.context,N.features(c,k,false)).risk
 assert.equal(risk(neutral,1),0)
 neutral.anemone.context=structuredClone(d.anemone.context)
 assert(risk(neutral,1)>.18&&!risk(neutral,0))
 N.hatch(neutral)
 assert.equal(risk(neutral,1),0)
 q.t=240;o.kind=2
 N.contact({...q,frozen:true},d,action())
 assert.equal(d.anemone.context.pulses,1)
 N.contact({...q,memory:false},d,a)
 assert.equal(d.anemone.context.pulses,0)
}
for(let i=0;i<17;i++)T.advance(w)
const snap=JSON.stringify(w)
for(const b of w.basins)for(const f of b.cells)P.decide(b,f)
assert.equal(JSON.stringify(w)===snap,true)
const copy=JSON.parse(snap)
for(let i=0;i<17;i++){T.advance(w);T.advance(copy)}
assert.equal(JSON.stringify(w)===JSON.stringify(copy),true)
console.log('No privileged labels, contact, cooldown, transfer, delay, gate, inheritance, safety, inspection and JSON replay passed')
