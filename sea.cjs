'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
const Sea=require('./sea'),Body=require('./body'),E=require('./expectations'),C=require('./column')
function make(){
 const p=P.pond('delta',true,'deep','column',true,true)
 P.setPredation(p,true)
 return E.enable(Body.enable(Sea.enable(S.enable(I.enable(L.enable(p))))))
}
{
 const p=make(),c=p.cells[0],b=c.body
 const start=b.pressure
 c.z=12
 const pump=()=>Body.exchange(p,c,{thrust:.6},0,0)
 const i=Sea.index(c)
 p.sea.oxygen[i]=.08
 pump()
 assert(b.pressure<start&&b.pressure>Body.pressure(12)&&b.change<0)
 assert(b.breath>0&&b.distress===0)
 for(let t=1;t<640;t++)pump()
 assert(Math.abs(b.pressure-Body.pressure(12))<.001)
 assert(b.breath>.9&&b.distress>.25&&p.physiology.pumping>1)
 const low=c.air,ache=b.distress
 p.sea.oxygen[i]=.95
 for(let t=0;t<320;t++)pump()
 assert(c.air>low&&b.distress<ache&&b.breath<.1)
 const noOxygen=make(),fish=noOxygen.cells[0]
 noOxygen.sea.oxygen.fill(0)
 for(let i=0;i<32;i++)Body.exchange(noOxygen,fish,{thrust:0},0,0)
 assert(fish.air<1&&noOxygen.sea.respiration===0)
 console.log('Low oxygen followed by recovery',low.toFixed(3),c.air.toFixed(3),ache.toFixed(3),b.distress.toFixed(3))
}
{
 const b={vx:0,vy:0}
 for(let i=0;i<100;i++)Body.coast(b,0,3)
 assert(Math.abs(b.vx-3)<1e-8)
 Body.coast(b,Math.PI/2,3)
 assert(b.vx>0&&b.vy>0)
 const speed=Math.hypot(b.vx,b.vy)
 Body.coast(b,0,0)
 assert(b.vx>0&&Math.hypot(b.vx,b.vy)<speed)
 for(let i=0;i<200;i++)Body.coast(b,0,0)
 assert(Math.hypot(b.vx,b.vy)<.00001)
}
{
 const p=make(),c=p.cells[0]
 Object.assign(c,{x:100,y:50,z:30,a:0})
 const f={kind:'light',id:2,x:124,y:50,z:30,band:1,power:.5,t:-1,duration:2}
 p.language.waves=[f]
 const before=structuredClone(p),a=P.decide(p,c)
 assert.deepEqual(p,before)
 assert(a.contact)
 // Physical gas levels do not instantaneously change any decision,
 // including sensory projection, forecast inputs or wake reflex.
 p.sea.oxygen.fill(0);c.air=0
 const d=P.decide(p,c)
 assert.deepEqual(a,d)
 Object.assign(c.body,{distress:.88,breath:.88,change:.52})
 const stressed=P.decide(p,c)
 assert.notDeepEqual(a.deep.features,stressed.deep.features)
 assert.notDeepEqual(a.integration.state,stressed.integration.state)
 assert.notDeepEqual(a.contact.features,stressed.contact.features)
 assert(!stressed.integration.next.asleep)
 const sight=C.sight(p,c,120)
 const call=()=>P.decide({...p,language:{...p.language,waves:[{...f,kind:'sound'}]}},c).language.raw[7]
 const clear=call()
 p.sea.algae.fill(.95)
 assert(C.sight(p,c,120)<sight)
 assert(P.decide(p,c).language.raw[10]<a.language.raw[10])
 assert.equal(call(),clear)
 const info={forecast:[0,.9,0],attention:-.4}
 E.weigh(info,.2,c.body,.8)
 assert(info.attention>0&&info.bias<0&&info.effort>0)
}
{
 const p=make(),c=p.cells[0]
 c.due=1
 P.step(p)
 const child=p.cells.find(o=>o.parent===c.id)
 assert(child.body&&child.body.nerves.length===24)
 assert.notDeepEqual(child.body.nerves,c.body.nerves)
 assert.equal(child.temporal.mind.social.w.weights,undefined)
 for(let i=0;i<270;i++)P.step(p)
 assert(p.outcomes.n>0&&p.outcomes.n===p.social.completed)
 assert(p.sea.harvest>0&&p.sea.respiration>0)
 const copy=JSON.parse(JSON.stringify(p))
 for(let t=0;t<36;t++){P.step(p);P.step(copy)}
 assert(JSON.stringify(copy)===JSON.stringify(p))
 for(const key of ['algae','debris','oxygen','nutrients','transmission']){
  assert(p.sea[key].every(v=>v>=0&&v<=3))
 }
 const now=p.outcomes.n
 p.reinforce=false
 for(let i=0;i<30;i++)P.step(p)
 assert.equal(now,p.outcomes.n)
}
{
 const p=make(),a=p.sea
 const clone=structuredClone(p)
 clone.sea.debris.fill(0)
 for(let t=1;t<=32;t++){
  p.t=clone.t=t;Sea.tick(p);Sea.tick(clone)
 }
 const sum=x=>x.reduce((n,v)=>n+v,0)
 assert(sum(a.oxygen)<sum(clone.sea.oxygen))
 assert(sum(a.nutrients)>sum(clone.sea.nutrients))
 assert(Sea.clarity(p,{x:959,y:719,z:45},12,12,8,20)>0)
}
console.log('Gas exchange, pressure, drag, sensation, light, forecasts, inheritance, ecology and replay passed')
