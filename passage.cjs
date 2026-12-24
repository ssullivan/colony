'use strict'
const assert=require('node:assert/strict')
const T=require('./passage'),P=require('./pond'),Sea=require('./sea'),K=require('./places')
const H=require('./habitat'),{create}=require('./passage-study.cjs')
function check(w){
 const ids=new Set()
 const [a,b]=w.basins
 assert.equal(a.t,b.t)
 for(const q of w.basins)for(const c of q.cells){
  assert(!ids.has(c.id))
  ids.add(c.id)
  assert(q.origins[c.root])
  assert(c.temporal&&c.body&&c.places&&c.temporal.mind.social)
 }
}
function park(c,m){c.x=m.x;c.y=m.y;c.z=m.z}
{
 const w=create('gate',false),[a,b]=w.basins
 check(w)
 const c=a.cells.find(c=>c.hunter)
 a.cells=[c];b.cells=[]
 c.age=241;c.due=127
 park(c,a.basin)
 K.remember(c.places,124,'meal',.45,[],1)
 const memory=c.places.records[0],mind=c.temporal.mind
 const caller=c.temporal.mind.social,body=c.body
 a.t=b.t=124
 T.advance(w)
 assert.equal(b.t,125)
 assert.equal(c.age,242)
 assert.equal(b.cells.length,0)
 assert.equal(w.traffic[0],0)
 w.open=true
 c.z=97;T.exchange(w)
 assert.equal(a.cells.length,1)
 park(c,a.basin)
 T.advance(w)
 assert.equal(c.age,243)
 assert.equal(a.cells.length,0)
 assert.equal(b.cells[0],c)
 assert.equal(c.due,127)
 assert.equal(c.temporal.mind,mind)
 assert.equal(c.temporal.mind.social,caller)
 assert.equal(c.body,body)
 assert(c.places.away.includes(memory))
 assert(!c.places.records.includes(memory))
 assert.equal(w.hunters,1)
 T.advance(w)
 assert.equal(a.t,127)
 const baby=b.cells.find(k=>k.parent===c.id)
 assert(baby&&baby.root===c.root&&baby.family===c.family)
 assert.equal(baby.age,0)
 assert.deepEqual(baby.places.records,[])
 check(w)
 a.t=b.t=375
 park(c,b.basin)
 c.crossedAt=306
 T.exchange(w)
 assert(b.cells.includes(c))
 c.crossedAt=126
 T.exchange(w)
 assert(a.cells.includes(c))
 assert(c.places.records.includes(memory))
 assert.equal(w.returns,1)
 assert.equal(w.travelers,1)
 assert.deepEqual(w.traffic,[1,1])
 check(w)
}
{
 const w=create('exchange',true),[a,b]=w.basins
 const at=p=>Sea.index({...p.basin,z:45})
 const i=at(a),j=at(b),keys=['oxygen','nutrients','algae','debris']
 for(const key of keys){a.sea[key][i]=1;b.sea[key][j]=.25}
 T.mix(a,b,-1)
 for(const key of keys){
  assert.equal(a.sea[key][i]+b.sea[key][j],1.25)
  assert(a.sea[key][i]<1&&b.sea[key][j]>.25)
 }
 a.t=b.t=125;T.tide(w)
 for(const q of [a,b]){
  const obj={x:q.basin.x+80,y:q.basin.y,z:60},off={...obj}
  H.drift(q,obj,7)
  H.drift({...q,basin:null},off,7)
  assert.equal(Math.sign(off.x-obj.x),Math.sign(q.basin.flow))
 }
}
{
 const w=create('delta',true)
 for(let i=0;i<160;i++)T.advance(w)
 assert(w.travelers>0)
 const loaded=structuredClone(w)
 for(const p of loaded.basins)P.initializeBrains(p)
 for(let i=0;i<175;i++){T.advance(w);T.advance(loaded)}
 check(w)
 assert.deepEqual(w,loaded)
 assert(w.basins.every(q=>q.births>54))
 // Upgrade an older single basin at a nonzero time, with existing descendants.
 const a=create('joining',false).basins[0]
 delete a.basin
 for(let i=0;i<400;i++)P.step(a)
 const residents=structuredClone(a.cells)
 const connected=T.connect(a)
 assert.deepEqual(a.cells,residents)
 const b=connected.basins[1]
 assert(b.food.every(f=>f.expires>a.t))
 assert(b.regions.every(r=>r.at>a.t))
 assert(b.cells.every(c=>c.id>a.births))
 assert.equal(b.sea.since,a.t)
 for(let i=0;i<100;i++)T.advance(connected)
 check(connected)
}
console.log('Tides, empty basins, pressure limits, predator gestation, lineage, place recall, mixing, save replay and upgrades passed')
