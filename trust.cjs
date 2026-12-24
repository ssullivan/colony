'use strict'
const assert=require('node:assert/strict')
const T=require('./temporal'),L=require('./skeptic-trial'),S=require('./skepticism')
const P=require('./pond'),C=require('./column')
{
 const p=S.equip(L.founder('coral'),'evolving'),q=S.equip(L.founder('coral'),'redraw')
 assert.deepEqual(p.cells.map(c=>c.g.skeptic),q.cells.map(c=>c.g.skeptic))
 const first=p.cells[0],g=first.g.skeptic
 const inherited={id:400,mind:{},g:{}},random=structuredClone(inherited)
 S.inherit(inherited,'evolving',42,first)
 S.inherit(random,'redraw',42,first)
 assert(inherited.g.skeptic.every((v,i)=>v>=0&&v<=1&&Math.abs(v-g[i])<=.2))
 assert.notDeepEqual(inherited.g.skeptic,random.g.skeptic)
 assert.notDeepEqual(inherited.g.skeptic,g)
 const a=S.create('evolving'),b=S.create('evolving')
 Object.assign(a,S.traits([0,0,0]))
 Object.assign(b,S.traits([1,1,1]))
 const ticket={value:1,values:[0,0,1]}
 S.confirm(a,ticket,0,8);S.confirm(b,ticket,0,8)
 assert.equal(a.changes,1);assert.equal(b.changes,0)
 assert(a.decay<b.decay)
 assert.equal(a.retained,0);assert.equal(b.retained,.6)
 for(let t=0;t<800;t++)T.step(p)
 const saved=JSON.parse(JSON.stringify(p))
 let born=0
 for(let t=0;t<1000;t++){
  T.step(p);T.step(saved)
  for(const c of p.cells)if(!c.age){
   born++
   assert.equal(c.mind.reason.seen,0)
   assert.equal(c.mind.reason.threshold,S.traits(c.g.skeptic).threshold)
  }
 }
 assert(born)
 assert.deepEqual(saved,p)
 assert.deepEqual(p.history.at(-1).traits,S.mean(p.cells))
 const source=L.newborn(p.cells[0].g),before=structuredClone(source),iter=L.test(source,'shift')
 let r
 do r=iter.next();while(!r.done)
 assert.equal(r.value.selected.length,18)
 assert.deepEqual(source,before)
}
{
 const p=S.equip(L.founder('inlet'),'evolving')
 const [c,n]=p.cells
 p.cells=[c,n];n.x=c.x;n.y=c.y;n.signals=[.25,.5,1]
 c.e=80
 assert.equal(T.hunger(c),.5)
 const snapshot=structuredClone(p),r=T.probe(p,c)
 assert.deepEqual(p,snapshot)
 assert.deepEqual(r.local,[.2,1/3,.5])
 assert(r.heard)
 p.mutePeers=true
 assert.deepEqual(T.probe(p,c).current,r.quiet)
 p.mutePeers=false
 p.calendar={...p.calendar,law:'shift',open:300,lead:120,t:200,start:0}
 n.signals=[1,0,0]
 assert.equal(T.probe(p,c).heard,false)
}
{
 const p=P.pond('delta',true,'mixed','column',true,true)
 P.setPredation(p,true)
 const [a,b]=p.cells
 for(const c of [a,b])Object.assign(c,{x:30,y:55,z:12,e:59})
 const baseline=structuredClone(p)
 C.emit(p,a,[.8,.1,.3],1)
 C.emit(baseline,a,[.8,.1,.3],1)
 const one=[.3,0,.4],two=[.8,.6,.1]
 C.deposit(p,[a,one,b,two])
 C.emit(baseline,a,one)
 const prior=P.decide(baseline,baseline.cells[0])
 const scent=C.withoutPeers(p,a)
 assert(scent)
 const before=structuredClone(p)
 assert.deepEqual(P.decide({...p,probeScent:scent},a).inputs,prior.inputs)
 assert.equal(P.decide(p,a).inputs[5],.5)
 assert.equal(P.decide(p,a,undefined,1).inputs[5],1)
 assert.deepEqual(p,before)
 C.emit(baseline,b,two)
 assert.deepEqual(p.field,baseline.field)
 assert.equal(C.withoutPeers(structuredClone(p),a),null)
 C.deposit(p,[a,one])
 assert.equal(C.withoutPeers(p,a),null)
}
const runs=require('./trust-results.json'),social=require('./social-results.json'),peer=require('./peer-results.json')
assert.equal(runs.length,54)
for(const r of require('./skeptic-live.json').filter(r=>r.mode==='adaptive')){
 const control=runs.find(s=>s.seed===r.seed&&s.mode==='adaptive'&&s.world==='seasons')
 assert.equal(r.living,control.living);assert.equal(r.births,control.births)
}
for(const r of peer.filter(r=>!r.mute)){
 const control=runs.find(s=>s.seed===r.seed&&s.mode==='evolving'&&s.world==='seasons')
 for(const key of ['living','births','livingTicks'])assert.equal(r[key],control[key])
}
for(const group of [social.results,peer]){
 assert.equal(group.length,12)
 for(const r of group.filter(r=>!r.mute)){
  assert(r.receivers>0&&r.receivers<=r.responses&&r.responses<=r.exposed&&r.exposed<=r.samples)
  assert(group.some(v=>v.seed===r.seed&&v.mute))
 }
}
console.log('Trust inheritance and resets, selected genome, hunger, peer isolation, saturation, save continuity and controls passed')
