'use strict'
const assert=require('node:assert/strict')
const F=require('./fitness-study.cjs'),P=require('./pond'),R=require('./living-reef')
const B=require('./arms'),H=require('./hunter-learning'),T=require('./hunting-range')
const w=H.enable(R.enable(F.setup('delta')))
const original=w.basins[0],first=original.cells.find(c=>c.hunter)
const blank=H.blank()
assert.deepEqual(first.hunt90.w,blank)
assert(!original.cells.some(c=>!c.hunter&&c.hunt90))
const snapshot=JSON.stringify(original)
assert.deepEqual(P.decide(original,first),P.decide(original,first))
assert(snapshot===JSON.stringify(original))
function setup(){
 const p=structuredClone(original)
 const c=p.cells.find(c=>c.hunter),g=p.cells.find(c=>!c.hunter)
 Object.assign(c,{age:230,x:92,y:110,z:30,a:0,e:54})
 Object.assign(g,{age:245,x:112,y:110,z:30,a:0,e:64})
 c.body.hunger=.6;g.arms.spines=0
 p.cells=[c,g]
 return {p,c,g,n:p.hunt90.counts}
}
{
 const {p,c,g,n}=setup()
 P.step(p)
 assert.equal(n.launched,1)
 const q=P.initializeBrains(JSON.parse(JSON.stringify(p)))
 for(const basin of [p,q]){
  const [hunter,grazer]=basin.cells
  Object.assign(grazer,{x:hunter.x+13,y:hunter.y,z:hunter.z})
  P.step(basin)
 }
 assert.equal(n.landed,1)
 assert.equal(p.hunts,1)
 assert(!p.cells.includes(g))
 assert.equal(c.hunt90.updates,1)
 assert.deepEqual(c.hunt90,q.cells[0].hunt90)
 assert.equal(H.events(q)[0].outcome,'landed')
 assert(c.hunt90.w.value.flat().some(v=>v>0))
 assert.deepEqual(c.hunt90.w.aim,blank.aim)
 const baby={hunter:true}
 H.hatch(baby)
 assert.deepEqual(baby.hunt90.w,blank)
 assert.notEqual(baby.hunt90.w.aim[0],first.hunt90.w.aim[0])
}
// Keep a target just beyond reach under the full pond controller.
{
 const {p,c,g,n}=setup()
 for(let i=0;i<=H.burst;i++){
  Object.assign(g,{x:c.x+23*Math.cos(c.a)-i*Math.sin(c.a),y:c.y+23*Math.sin(c.a)+i*Math.cos(c.a),z:c.z+i})
  P.step(p)
 }
 assert.equal(n.missed,1)
 assert.equal(n.aims,1)
 assert.equal(n.trained,1)
 assert.equal(p.hunts,0)
 assert(c.hunt90.w.aim.every(row=>row.some(v=>v!==0)))
 const before=structuredClone(c.hunt90)
 const q=P.initializeBrains(JSON.parse(JSON.stringify(p)))
 assert.deepEqual(q.cells[0].hunt90,before)
 assert(!H.events(q).length)
}
{
 const {p,c,g,n}=setup()
 P.step(p)
 g.arms.spines=1
 p.race.state=0
 Object.assign(g,{x:c.x+13,y:c.y,z:c.z})
 P.step(p)
 assert.equal(p.race.blocks,1)
 assert.equal(n.defended,1)
 assert.equal(n.trained,1)
 assert.equal(p.hunts,0)
 assert(c.hunt90.w.value.flat().some(v=>v<0))
 assert.deepEqual(c.hunt90.w.aim,blank.aim)
 assert(c.pain.levels[0]>.5)
}
function stroke({p,c},d,extra={}){
 p.t++
 const a={ready90:true,sight90:d?[d,0,0]:null,targets:d?[{x:d,y:0,z:0,dist:d}]:[],
  range:95,integration:{next:{asleep:false}},hidden:[0,0],thrust:.6,dive:0,turn:0,...extra}
 B.act(p,c,a)
 H.finish(p,c,a)
 return a
}
for(const reason of ['defended','lost','switched','rival','died','travel','interrupted']){
 const u=setup(),{p,c,n}=u
 stroke(u,20)
 assert.equal(n.launched,1)
 if(reason==='defended')stroke(u,14,{victim:true,catch90:'defended'})
 if(reason==='lost')stroke(u,null)
 if(reason==='switched')stroke(u,20,{second90:[20,2,0]})
 if(reason==='rival')stroke(u,14,{victim:true,contested90:true})
 if(reason==='died')stroke(u,18,{dead:true})
 if(reason==='travel')H.interrupt(p,c,'travel')
 if(reason==='interrupted')stroke(u,18,{integration:{next:{asleep:true}}})
 assert.equal(n[reason],1,reason)
 assert.equal(c.hunt90.pending,null)
 assert.deepEqual(c.hunt90.w.aim,blank.aim)
 if(['defended','lost'].includes(reason))assert(c.hunt90.w.value.flat().some(v=>v<0))
 else assert.deepEqual(c.hunt90.w,blank)
}
{
 const u=setup(),{c,n,p}=u
 c.canopy86=true;c.arms.style=1
 for(let i=0;i<80;i++)stroke(u,null)
 assert(n.empty&&n.departures)
 assert(c.hunt90.w.value[0][0]<0)
 p.memory=false
 stroke(u,null)
 assert.deepEqual(c.hunt90.w,blank)
}
for(const freeze of ['frozen','reinforce','off','fixed','success']){
 const u=setup(),{p,c}=u
 if(freeze==='frozen')p.frozen=true
 else if(freeze==='reinforce')p.reinforce=false
 else H.enable({basins:[p]},freeze)
 for(let i=0;i<6;i++)stroke(u,25,{sight90:[25,i*2,0]})
 assert.deepEqual(c.hunt90.w,blank)
}
{
 const u=setup(),{p,c}=u
 for(let i=0;i<310;i++)stroke(u,26,{sight90:[26,i%5*2,i%5]})
 assert.equal(H.events(p).length,48)
 assert(c.hunt90.w.aim.every(r=>r.some(v=>v!==0)))
 assert([...c.hunt90.w.aim,...c.hunt90.w.value].flat().every(x=>Math.abs(x)<=1))
}
const trained=T.teach(first,1,3)
assert(trained.events.every(e=>e.outcome==='missed'))
for(const sign of [-1,1]){
 const r=T.twins(first,1,sign*3,3)
 assert.deepEqual(r.transfer,r.learned)
 assert(sign*(r.learned.samples[0].turn-r.frozen.samples[0].turn)>0)
 assert.deepEqual(T.teach(first,1,3,'success').w,blank)
}
assert(snapshot===JSON.stringify(original))
console.log('Hunter learning passed real capture, reload, eligibility, censoring, amnesia, bounded history and mirrored transfer')
