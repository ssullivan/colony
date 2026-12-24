'use strict'
const assert=require('node:assert/strict')
const {create}=require('./imagination-study.cjs'),I=require('./imagination'),P=require('./pond')
const S=require('./silt'),T=require('./passage'),Trial=require('./imagination-trial')
const column=require('./column'),sea=require('./sea')
const copy=structuredClone
const reef=()=>S.enable(create('delta','full'))
const same=assert.deepEqual
const action=c=>({breath:c.body.breath,integration:{next:{asleep:false},sky:{hazard:false}},
 inputs:Array(12).fill(0),thrust:.8,dive:.2})
{
 const w=reef(),p=w.basins[0],c=p.cells.find(c=>!c.hunter),m=c.imagine
 Object.assign(c,{x:112,y:90,z:160})
 m.previous=0;c.body.breath=.12
 const a=action(c),before=copy(c)
 I.plan(p,c,a);same(c,before)
 assert(a.imaging.onset)
 const j=a.maneuver
 assert.equal(a.imaging.predictions.length,3)
 for(const series of a.imaging.predictions)for(const y of series)same(y,a.imaging.now)
 I.finish(p,c,a)
 const first=copy(a.imaging.predictions)
 for(let t=1;t<120;t++){
  p.t=t
  const b=action(c)
  if(t<8){I.plan(p,c,b);assert.equal(b.maneuver,j)}
  c.body.breath=.05
  I.finish(p,c,b)
  if(t===6)same(m.samples,[0,0,0])
  if(t===7)same(m.samples,[1,0,0])
  if(t===39)same(m.samples,[1,1,0])
 }
 same(m.samples,[1,1,1])
 assert(!m.queue.length)
 same(m.last.predictions,first)
 for(let i=0;i<4;i++)assert.equal(m.weights.slice(i*180,(i+1)*180).some(Boolean),i===j)
 const trained=copy(m.weights)
 m.override=2;c.body.breath=.17
 const d=action(c);I.plan(p,c,d)
 assert(d.dive<0)
 I.finish(p,c,d)
 const e=action(c);e.integration.sky.hazard=true
 I.plan(p,c,e);assert.equal(e.dive,.2);assert.equal(e.interrupt,'danger')
 I.finish(p,c,e)
 assert(!m.active&&!m.queue.length)
 same(trained,m.weights)
 const child={id:3000,body:c.body}
 I.hatch(p,child,c)
 assert.equal(child.imagine.weights.length,720)
 assert(!child.imagine.weights.some(Boolean))
 assert.notDeepEqual(child.imagine.genes,m.genes)
 for(const key of ['reinforce','forecast','memory']){
  const f=action(c)
  I.plan({...p,[key]:false},c,f);assert.equal(f.maneuver,undefined)
 }
 p.memory=false
 I.finish(p,c,action(c))
 assert(!m.weights.some(Boolean)&&!m.last)
}
{
 const w=reef(),p=w.basins[0],c=p.cells.find(c=>!c.hunter)
 Object.assign(c,{x:955,y:80,z:177,a:Math.PI})
 const b=p.silt,i=S.index(c)
 c.imagine.override=3
 const a=action(c),d=action(c)
 b.cache[i]=0;I.plan(p,c,a)
 b.cache[i]=S.meal;I.plan(p,c,d)
 same(a,d)
 assert.equal(a.imaging.arm,3)
 assert.equal(a.imaging.predictions.length,4)
 assert.equal(a.thrust,.8*.52)
 const count=p.food.length,energy=c.e
 S.tick(p);S.sweep(p,c,d)
 assert.equal(c.e,energy-S.fee)
 assert.equal(b.cache[i],0)
 assert.equal(p.food.length,count)
 S.release(p)
 assert.equal(p.food.at(-1).sifted,c.id)
 assert.equal(p.food.length,count+1)
 const measure=()=>b.sand.reduce((s,x)=>s+x,0)+b.clouds.reduce((s,o)=>s+o.mass,0)
 for(let t=1;t<=S.lifetime;t++){
  p.t=t;S.tick(p);S.release(p)
  assert(Math.abs(measure()-b.sand.length)<1e-9)
  if(t===5){
   const o=b.clouds[0],k=sea.index(o)
   assert(o.x>=0&&o.x<960&&p.sea.silt[k]>0)
   const clear={...p,sea:{...p.sea,silt:undefined}}
   const eye={...o,diving:c.diving}
   assert(column.sight(p,eye,160)<column.sight(clear,eye,160))
   assert(sea.clarity(p,o,0,0,0,60)<sea.clarity(clear,o,0,0,0,60))
  }
 }
 assert(!b.clouds.length&&!p.sea.silt.some(Boolean))
 assert(b.sand[i]<1&&b.sand.some(x=>x>1))
 const plant=p.forest.beds[0]
 Object.assign(c,{x:plant.x,y:plant.y,z:require('./kelp').crown(plant)})
 assert.equal(S.patch(p,c),S.n)
}
{
 const w=reef(),p=w.basins[0],c=p.cells.find(c=>!c.hunter&&S.sense(p,c)&&P.decide(p,c).imaging)
 const original=copy(w)
 same(P.decide(p,c),P.decide(p,c));same(w,original)
 const branches=[0,1,2,3].map(i=>{
  const fork=Trial.begin(w,c.id,i)
  while(fork.step()){}
  return fork
 })
 const r=Trial.report(w,c.id,branches)
 assert.equal(r.branches[3].sweep.id,c.id)
 for(const b of branches)same(b.choice().predictions,r.predictions)
 same(w,original)
 for(let t=0;t<53;t++)T.advance(w)
 const resumed=JSON.parse(JSON.stringify(w))
 for(let t=0;t<28;t++){T.advance(w);T.advance(resumed)}
 assert(JSON.stringify(w)===JSON.stringify(resumed))
}
console.log('Decision purity, sensor isolation, credit timing, interruption, inheritance, sediment transport, food, obscuration, fork isolation and replay passed')
