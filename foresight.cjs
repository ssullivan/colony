'use strict'
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs'),I=require('./imagination'),F=require('./foresight')
const T=require('./passage'),Trial=require('./imagination-trial')
const same=assert.deepEqual,copy=structuredClone
const action=c=>({breath:c.body.breath,integration:{next:{asleep:false},sky:{hazard:false}},
 inputs:Array(12).fill(0),thrust:.8,dive:.2})
const close=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' != '+y)
{
 // Check the constrained least-squares solution against a grid,
 // including optima on each edge and collinear predictions.
 const m={}
 F.reset(m)
 for(let j=0;j<36;j++){
  const x=[.75,.2,-.35],z=j%2?[.15,-.7,.25]:x
  const y=[Math.sin(j),Math.cos(j),Math.sin(j*4)]
  const dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0)
  m.trust.local.splice(0,5,dot(x,x),dot(z,z),dot(x,z),dot(x,y),dot(z,y))
  const [a,b]=F.weights(m.trust,0,0,0)
  assert(a>=0&&b>=0&&a+b<=1+1e-12)
  const loss=(u,v)=>.008*(u*u+v*v)+y.reduce((s,t,k)=>s+(t-u*x[k]-v*z[k])**2,0)
  const best=loss(a,b)
  for(let u=0;u<=50;u++)for(let v=0;v<=50-u;v++)assert(best<=loss(u/50,v/50)+1e-12)
  same(F.weights(m.trust,1,0,0),[0,0])
  same(F.weights(m.trust,0,1,0),[0,0])
  same(F.weights(m.trust,0,0,1),[0,0])
 }
}
{
 const w=create('delta','replay'),p=w.basins[0],c=p.cells.find(c=>!c.hunter),m=c.imagine
 Object.assign(c,{x:112,y:90,z:160})
 m.previous=0;c.body.breath=.12
 m.weights.fill(.03)
 const a=action(c),before=copy(c)
 I.plan(p,c,a);same(c,before)
 const q=a.imaging
 assert(q.onset)
 for(const series of q.predictions)for(const y of series)same(y,q.now)
 I.finish(p,c,a)
 const original=copy(m.active)
 m.weights.fill(-.02)
 for(let t=1;t<120;t++){
  p.t=t
  const b=action(c)
  I.plan(p,c,b)
  c.body.breath=.19
  I.finish(p,c,b)
  if(t===6)same(m.samples,[0,0,0])
  if(t===7)same(m.samples,[1,0,0])
  if(t===39)same(m.samples,[1,1,0])
 }
 same(m.samples,[1,1,1])
 assert.equal(m.trust.history.length,3)
 for(const [h,s] of p.foresight.scores.entries()){
  assert.equal(s.n,1)
  const r=m.trust.history[2-h]
  same(r.raw,original.audit.raw[h])
  same(r.used,original.predicted[h])
  close(s.used[1],(.19-.12)**2)
  close(s.raw[1],(.19-r.raw[1])**2)
  same(s.hold,s.used)
 }
 const direct=arm=>F.weights(m.trust,arm,0,1)[0]
 assert(direct(q.arm)>direct((q.arm+1)%3)&&direct((q.arm+1)%3)>0)
 const sleep=()=>{
  p.t++
  const b=action(c);b.integration.next.asleep=true
  I.plan(p,c,b);I.finish(p,c,b)
 }
 const prev=copy(m.weights),scores=copy(p.foresight.scores),stats=copy(m.trust.local)
 p.frozen=true
 for(let i=0;i<6;i++)sleep()
 p.frozen=false
 for(let i=0;i<5;i++)sleep()
 same(m.weights,prev)
 assert.equal(m.trust.smooth,null)
 sleep()
 assert.equal(m.trust.replays,1)
 assert.notDeepEqual(m.weights,prev)
 for(let j=0;j<prev.length;j++)if(Math.floor(j/60)!==3*q.arm)same(m.weights[j],prev[j])
 for(let i=0;i<20;i++)sleep()
 same(m.trust.dreams,[])
 same(m.trust.local,stats)
 same(p.foresight.scores,scores)
 assert.equal(p.foresight.replays,3)
 const trusted=copy(m.trust)
 F.score(p.foresight,m,original,0,q.now,true)
 same(m.trust,trusted)
 for(let i=0;i<17;i++)F.score(p.foresight,m,original,0,q.now,false)
 same(m.trust.history.length,9);same(m.trust.dreams.length,12)
 const child={body:c.body,id:500}
 I.hatch(p,child,c)
 same(child.imagine.trust,before.imagine.trust)
 p.memory=false
 sleep()
 same(m.trust,before.imagine.trust)
}
{
 // Decisions already in flight in v31 may finish after enabling v32.
 const w=create('old','full'),p=w.basins[0],c=p.cells[0]
 c.body.breath=.13;c.imagine.previous=0
 const a=action(c)
 I.plan(p,c,a);I.finish(p,c,a)
 assert(c.imagine.active)
 const prev=copy(c.imagine)
 F.enable(w,'blend')
 for(const key in prev)same(c.imagine[key],prev[key])
 for(p.t=1;p.t<8;p.t++){
  const b=action(c)
  I.plan(p,c,b);I.finish(p,c,b)
 }
 same(c.imagine.samples,[1,0,0])
 assert.equal(p.foresight.scores[0].n,0)
 c.body.breath=.19
 const b=action(c)
 I.plan(p,c,b);I.finish(p,c,b)
 assert(c.imagine.active.audit)
 const stop=action(c);stop.integration.sky.hazard=true
 p.t++;I.plan(p,c,stop);I.finish(p,c,stop)
 assert(!c.imagine.active)
 assert.equal(c.imagine.last.stop,'danger')
 assert.equal(c.imagine.trust.dreams.length,0)
}
{
 const w=create('tidal','replay')
 for(let i=0;i<100;i++)T.advance(w)
 const saved=JSON.stringify(w),restored=JSON.parse(saved),p=w.basins[0]
 assert(p.foresight.scores[0].n>0)
 const branch=Trial.begin(w,p.cells[0].id,0,3)
 while(branch.step()){}
 assert.equal(JSON.stringify(w),saved)
 for(let i=0;i<50;i++){T.advance(w);T.advance(restored)}
 assert(JSON.stringify(restored)===JSON.stringify(w))
}
console.log('Calibration, delayed outcomes, replay, upgrades, interruptions, isolation and save round trip passed')
