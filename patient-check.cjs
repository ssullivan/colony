'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict'),F=require('./frontier'),A=require('./patient'),P=require('./pond')
const B=require('./arms'),H=require('./hunter-learning'),S=require('./shoal'),web=require('./food-web')
const fish=w=>w.basins.flatMap(p=>p.cells).filter(c=>c.hunter)
const start=(seed,mode='learn')=>A.enable(F.start(seed,'loop'),mode)
const w=start('delta')
assert.deepEqual(fish(w).map(c=>c.arms.style).sort(),[0,0,1,1,2,2])
const legacy=F.start('delta','loop')
assert(!legacy.basins.some(p=>p.patient)&&!fish(legacy).some(c=>c.patient))
assert.deepEqual(fish(w).map(c=>[c.id,c.e]),fish(legacy).map(c=>[c.id,c.e]))
assert.deepEqual(w.basins.map(p=>p.web.opening),legacy.basins.map(p=>p.web.opening))
const c=fish(w).find(c=>c.arms.style===2),p=w.basins.find(p=>p.cells.includes(c))
const before=structuredClone(c)
assert.deepEqual(P.decide(p,c),P.decide(p,c))
assert.deepEqual(c,before)
const isolated=()=>{
 const b=structuredClone(p),h=b.cells.find(x=>x.id===c.id)
 Object.assign(h,{x:1000,y:340,z:112,a:0,digest:0,surfacing:false})
 Object.assign(h.body,{distress:0,breath:0,pressure:.8})
 b.cells=[h];b.food=[];b.web.shoal.fish=b.web.shoal.fish.slice(0,1)
 return [b,h,b.web.shoal.fish[0]]
}
const [b,h]=isolated()
const decision=(z,sample=.9)=>{
 const a={cost:0,thrust:.5,turn:0,dive:0,integration:{next:{},sky:{}},hidden:[0,0],hunt90:{target:null,cover:false}}
 assert(A.plan(z,a,a.hunt90,null,true,sample))
 return a
}
assert.equal(decision(h).patient104.kind,1)
for(let t=0;t<A.span;t++)A.finish(b,h,decision(h))
assert.equal(h.patient.empty,1)
assert.equal(h.patient.updates,1)
assert.equal(h.patient.lit,12)
assert.notEqual(decision(h).patient104.kind,1)
assert.deepEqual(c,before)
const fixed=structuredClone(h)
A.hatch(fixed)
for(let t=0;t<A.span;t++)A.finish({...b,frozen:true},fixed,decision(fixed))
assert.equal(fixed.patient.updates,0)
assert.equal(decision(fixed).patient104.kind,1)
const r={}
A.finish(b,h,decision(h))
A.trace(h,r)
assert(r.search104)
A.digest(b,h,r,1,.9)
assert.equal(h.patient.lessons,1)
H.interrupt(b,h,'travel')
assert(!h.patient.active&&!h.patient.glow&&!h.patient.credit)
A.finish({...b,memory:false},h,decision(h))
assert.deepEqual(h.patient,c.patient)
for(const style of [0,1,2]){
 const [q,hunter,prey]=isolated()
 hunter.arms.style=style
 Object.assign(prey,{x:1015,y:340,z:112})
 assert.equal(P.decide(q,hunter).victim,prey)
 hunter.digest=3;assert(!P.decide(q,hunter).victim)
 hunter.digest=0;prey.x=1016;assert(!P.decide(q,hunter).victim)
}
function lure(glow,warning=false,still=true){
 const [q,hunter,prey]=isolated()
 Object.assign(hunter.patient,{glow,still})
 assert.equal(B.lit(hunter),glow)
 Object.assign(prey,{x:1060,y:340,z:102,a:Math.PI/2,rest:0})
 const reset=()=>Object.assign(prey,{x:1060,y:340,z:102,a:Math.PI/2,rest:0})
 for(let k=0;k<4;k++){
  reset()
  S.step(q,web)
  if(k===0)assert.equal(q.patient.drawn,+glow)
  if(warning){reset();prey.x=1013}
  S.step(q,web)
  if(warning)assert.equal(prey.mind.alarm,12)
 }
 reset()
 S.step(q,web)
 return {turn:prey.a-Math.PI/2,drawn:q.patient.drawn,avoided:q.patient.avoided,weights:prey.mind.light104.w}
}
const dark=lure(false),light=lure(true),wary=lure(true,true),exposed=lure(false,false,false)
console.log({dark,light,wary,exposed})
assert(light.turn>dark.turn&&dark.turn>exposed.turn&&wary.turn<0&&wary.avoided>0)
assert(light.weights.every(v=>!v)&&wary.weights.some(v=>v>0))
for(let t=0;t<38;t++)F.advance(w)
const twin=structuredClone(w)
F.advance(w);F.advance(twin)
assert.deepEqual(fish(w).map(c=>c.patient),fish(twin).map(c=>c.patient))
for(const q of w.basins)assert(Math.abs(web.audit(q).error)<1e-5)
console.log('Cohort, energy, private search, empty wait, gut credit, range, lure response and replay passed')
