'use strict'
const {isolate}=require('./ambush-tank.cjs')
const assert=require('node:assert/strict')
const A=require('./patient'),B=A.brain,F=require('./frontier'),P=require('./pond'),H=require('./hunter-learning')
const Arms=require('./arms'),web=require('./food-web')
const w=A.enable(F.start('delta','loop'),'learn','learn')
const hunters=w.basins.flatMap(p=>p.cells).filter(c=>c.hunter)
assert.equal(hunters.filter(c=>c.patient.ambush).length,2)
const original=hunters.find(c=>c.patient.ambush)
const pool=w.basins.find(p=>p.cells.includes(original))
const p=isolate(pool,original),c=p.cells[0],prey=p.web.shoal.fish[0]
const m=c.patient,b=m.ambush
const inherited=structuredClone(b.genes)
Object.assign(prey,{x:c.x+60,y:c.y,z:c.z-10})
const before=structuredClone(c)
assert.deepEqual(P.decide(p,c),P.decide(p,c))
assert.deepEqual(c,before)
for(const k of [0,1,2,3]){
 const power=Array.from({length:32},(_,i)=>B.display(k,i))
 assert.equal(power.reduce((n,v)=>n+v),k?16:0)
}
const choose=(distance,prey=2,speed=null)=>{
 const h={cover:false,target:distance?[distance,0,0]:null,speed}
 const a={cost:0,dive:0,thrust:.8,turn:0,integration:{sky:{},next:{}},hidden:[0,0],
  hunt90:h,targets:distance?[{prey100:prey}]:[]}
 B.plan(c,a,h,Arms.steer||(()=>{}),.9)
 return a
}
const step=a=>A.finish(p,c,a)
const start=choose(60)
assert.equal(start.ambush105.kind,1)
step(start)
assert(Arms.lit(c))
assert(choose(58,2,[-2,0,0]).ambush105.x[15]>0)
assert(choose(62,2,[2,0,0]).ambush105.x[15]<0)
assert.equal(choose(60,1).ambush105.kind,6)
assert.equal(choose(36).ambush105.kind,1)
assert.equal(choose(18).ambush105.kind,7)
// Reinforcing the lamp alone cannot suppress release. The release row can.
b.w[1][0]=1
assert.equal(choose(18).ambush105.kind,7)
b.w[7][0]=-.9
assert.notEqual(choose(18).ambush105.kind,7)
b.w[1][0]=b.w[7][0]=0
step(choose(18))
assert.equal(b.credit.length,1)
assert(b.prey[2]>0)
const r={prey100:2}
A.trace(c,r)
assert.deepEqual(r.search104.rows.map(v=>v.kind),[7,1])
const wrong={prey100:0}
A.trace(c,wrong)
assert(!wrong.search104)
const old=structuredClone(b.w)
A.digest({...p,frozen:true},c,r,1,.9)
assert.deepEqual(b.w,old)
A.digest(p,c,r,1,.9)
assert.notDeepEqual(b.w[1],old[1])
assert.notDeepEqual(b.w[7],old[7])
assert.equal(m.lessons,1)
const child={id:1234,arms:{style:2}}
A.hatch(child,'learn',c)
assert(child.patient.ambush.w.flat().every(v=>v===0))
assert(child.patient.ambush.genes.some((row,i)=>row.some((v,j)=>v!==inherited[i][j])))
assert(child.patient.ambush.genes.every((row,i)=>row.every((v,j)=>Math.abs(v-inherited[i][j])<.019)))
assert.deepEqual(b.genes,inherited)
assert(original.patient.ambush.w.flat().every(v=>!v))
H.interrupt(p,c,'travel')
assert(!m.active&&!m.glow&&!b.credit.length)
A.finish({...p,memory:false},c,choose(0))
assert.deepEqual(m.ambush.genes,inherited)
assert(m.ambush.w.flat().every(v=>!v))
for(let i=0;i<25;i++)step(choose(0))
assert(m.empty>0&&m.updates>0)
for(const d of [15,16]){
 Object.assign(prey,{x:c.x+d,y:c.y,z:c.z})
 assert.equal(P.decide(p,c).victim===prey,d===15)
}
const older=A.enable(F.start('delta','loop'))
assert(!older.basins.some(p=>p.patient.ambush))
const copy=structuredClone(w)
for(let i=0;i<8;i++){F.advance(w);F.advance(copy)}
for(const p of w.basins)assert(Math.abs(web.audit(p).error)<1e-5)
const states=w=>w.basins.flatMap(p=>p.cells).map(c=>c.patient)
assert.deepEqual(states(w),states(copy))
console.log('Display costs, closings, release learning, digestion, private inheritance, range, replay and energy passed')
