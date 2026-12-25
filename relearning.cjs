'use strict'
const assert=require('node:assert/strict'),D=require('./digestion'),R=require('./relearning')
const {setup}=require('./plume-study.cjs'),T=require('./passage'),A=require('./relearning-trial')
const P=require('./pond'),zones=require('./regions'),F=require('./forage')
const same=assert.deepEqual,clone=structuredClone
const w=R.enable(setup('delta'),'ordered'),copy=()=>clone(w)
const one=[.8,.1,.15,.2],two=[.1,.85,.4,.8]
const bite=(p,c,value,kind=1)=>D.swallow(p,c,{shear:{choice:null}},kind,value)
const wait=(p,c,t)=>{for(let i=0;i<t;i++)D.tick(p,c)}
{
 const p=copy().basins[0],c=p.cells.find(c=>!c.hunter)
 p.regions[0].state=0;p.regions[1].state=0
 const f={kind:1,x:319,y:175,z:75}
 R.condition(p,f);assert.equal(f.payload,38)
 f.x=324;R.condition(p,f)
 assert(f.payload<38&&f.payload>36)
 const cold={...f,z:159},warm={...f,z:15}
 for(let t=0;t<60;t++){R.condition(p,cold);R.condition(p,warm)}
 assert(cold.payload>warm.payload&&warm.payload> -12)
 Object.assign(c,{x:319,y:175,z:75})
 assert.equal(zones.eat(p,c,warm),warm.payload)
 const passive=[{hand:true},{mineral:true},{bud:0}]
 for(const item of passive){R.condition(p,item);assert(!('payload' in item))}
 // Different histories of otherwise identical food are hidden from
 // the controller both at contact and until the delayed reaction.
 p.cells=[c];p.food=[{...f,payload:-12}]
 const q=clone(p),d=q.cells[0]
 q.food[0].payload=38
 same(P.decide(p,c),P.decide(q,d))
 bite(p,c,-12);bite(q,d,38)
 wait(p,c,32);wait(q,d,32)
 same(P.decide(p,c),P.decide(q,d));same(c.palate,d.palate)
 assert.equal(c.palate.flex.count,0)
 wait(p,c,98);wait(q,d,98)
 assert(R.history(c.palate.flex)[0].signal<0&&R.history(d.palate.flex)[0].signal>0)
}
{
 const p=copy().basins[0],c=p.cells[0],m=c.palate.flex
 const pred=(sense,mode='adaptive')=>R.predict(m,sense,1,-.6,mode)
 const train=(scent,signal,share=1)=>R.learn(m,{scent,kind:1,age:52,prediction:pred(scent)},share,signal)
 same(pred(one).chosen,-.6)
 for(let i=0;i<5;i++){train(one,1);train(two,-1)}
 assert(m.units.length===2&&pred(one).fast>.7&&pred(two).fast<-.7)
 assert(pred(one).weight>.5)
 assert.equal(pred(one,'fast').weight,1)
 assert.equal(pred(one,'familiar').weight,0)
 assert.equal(pred(one,'fixed').weight,.5)
 const trust=pred(one).weight
 for(let i=0;i<5;i++)train(one,-.6)
 assert(pred(one).weight<trust)
 const saved=clone(m)
 train(one,.6,.01);same(m,saved)
 for(let i=0;i<16;i++)train([i&1,(i>>1)&1,(i>>2)&1,(i>>3)&1],1)
 assert.equal(m.units.length,R.limit);assert.equal(R.history(m).length,8)
 const child={id:11177,nose:c.nose,palate:{}}
 R.hatch(p,child,c)
 const a=child.palate.flex
 assert(a.units.length===0&&a.count===0&&a.advantage===0)
 assert(Math.abs(a.rate-m.rate)<.044&&Math.abs(a.sensitivity-m.sensitivity)<.29)
 p.memory=false;D.empty(c.palate)
 assert(!m.units.length&&!m.count&&!R.history(m).length)
}
{
 const p=copy().basins[0],c=p.cells[0],m=c.palate
 m.delay=55;m.genes[1]=12
 D.remember(m,1,.4,0);D.remember(m,2,.4,0)
 m.traces[0].age=60;m.traces[1].age=56
 assert.equal(D.assign(m,'trace').length,2)
 assert.equal(D.assign(m,'ordered')[0].r.kind,1)
 m.traces[0].age=105
 assert.equal(D.assign(m,'ordered')[0].r.kind,2)
 assert.equal(D.assign(m,'fifo')[0].r.kind,1)
 D.feel(m,-1,'ordered');assert.equal(m.isolated,0)
 assert.equal(D.assign(m,'ordered')[0].r.kind,1)
 D.feel(m,1,'ordered');assert.equal(D.assign(m,'ordered').length,0)
}
{
 for(const disable of ['memory','context','reinforce','frozen','none','blind']){
  const p=copy().basins[0],c=p.cells[0]
  if(disable==='none')p.digestion.mode='none'
  else if(disable==='blind')p.plumes.mode='blind'
  else p[disable]=disable==='frozen'
  bite(p,c,40);wait(p,c,130)
  assert(!c.palate.flex.count)
 }
}
{
 const q=copy(),[a,b]=q.basins,c=a.cells[0]
 a.cells=[c];b.cells=[];a.t=b.t=124;c.age=90
 for(const key of ['x','y','z'])c[key]=a.basin[key]
 c.nose.sense=one.slice()
 bite(a,c,35)
 const old=clone(c.palate.traces[0].prediction)
 // Predictions and smell are those recorded before crossing.
 require('./flavor').train(c.palate.flavor,1,-.8,1)
 T.advance(q)
 assert.equal(b.cells[0],c)
 const saved=JSON.parse(JSON.stringify(q))
 for(let i=0;i<95;i++){T.advance(q);T.advance(saved)}
 same(JSON.parse(JSON.stringify(q)),JSON.parse(JSON.stringify(saved)))
 const m=c.palate.flex
 same(m.units[0].center,one)
 assert.equal(R.history(m)[0].chosen,old.chosen)
 assert.equal(b.relearning.samples,1)
}
{
 const q=copy(),env=A.prepare(q,1,45)
 for(const rule of ['ordered','trace','fifo']){
  const spaced=A.run(q.basins[0].cells[2],env,0,2,false,rule)
  const crowded=A.run(q.basins[0].cells[2],env,0,2,true,rule)
  same(crowded.steps.slice(0,2),spaced.steps.slice(0,2))
  same(crowded.steps.map(x=>x.kind),[0,2,1,2,1])
  assert.equal(crowded.home,1);assert.equal(crowded.away,2)
  for(const entry of crowded.steps)for(const where of ['home','away']){
   const scores=entry[where]
   assert(Object.values(scores).every(Number.isFinite))
   assert(Math.abs(scores.fixed-(scores.fast+scores.familiar)/2)<1e-8)
  }
 }
 same(q,w)
}
for(const k of [0,1,2])for(const detail of [true,false]){
 let count=0
 F.visit(k,detail,.45,0,0,0,(a,b,c,col,s)=>{
  assert([...a,...b,...c,...col,s].every(Number.isFinite))
  count++
 })
 assert(count>8)
}
console.log('Particle conditioning, sensory isolation, fast learning, reversal, order, controls, migration, persistence, paired probes and meshes passed')
