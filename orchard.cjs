'use strict'
const assert=require('node:assert/strict')
const O=require('./orchards'),T=require('./passage'),P=require('./pond'),S=require('./sea')
const make=()=>require('./orchard-study.cjs').setup(require('./fanout').enable(require('./foresight-study.cjs').create('delta','replay')),'return')
const w=make(),p=w.basins[0],c=p.cells.find(o=>!o.hunter)
const wall=p.ledges.walls[0],b=p.orchard.beds[0]
const spot=(x,z=0)=>({x:wall.x+x,y:wall.y,z:wall.z+z})
{
 const water=p.sea
 const sum=a=>a.reduce((n,x)=>n+x,0)
 const budget=()=>sum(water.nutrients)+sum(water.debris)+sum(p.orchard.beds.map(b=>b.reserve))+
  O.cost*p.food.filter(f=>f.orchard!=null).length
 const initial=budget()
 while(p.t<b.first+b.period){p.t++;O.tick(p)}
 assert(Math.abs(budget()-initial)<1e-8)
 assert.equal(p.food.filter(f=>f.orchard===0).length,4)
 assert(water.nutrients[S.index(b)]>=0)
 Object.assign(c,spot(-71),{a:0})
 const cue=O.sense(p,c)
 assert(cue.level>0&&cue.front>0)
 const before=JSON.stringify(w)
 P.decide(p,c)
 assert(before===JSON.stringify(w))
 p.food.length=0
 assert.deepEqual(O.sense(p,c),cue)
 p.plumes.mode='blind';assert.equal(O.sense(p,c),null)
 p.plumes.mode='cautious'
 const a={meal:-1,targets:[],integration:{sky:{},next:{}},turn:0,dive:0,thrust:.6,evade:true}
 O.plan(p,c,a,cue);assert(!a.orient)
 Object.assign(c.body,{hunger:.6,distress:0})
 a.evade=false
 O.plan(p,c,a,cue);assert.equal(a.orient,'scent')
 const visit={nectar:{level:.6},swallowed:true,view:[],pressure:c.body.pressure,heading:c.a}
 O.update(p,c,visit)
 c.age+=201;O.update(p,c,visit)
 assert.equal(c.foraging.records[0].wait,187)
 c.foraging.records[0].front=86
 c.age+=156
 assert(O.recall(c,[]))
 const child={}
 O.hatch(child);assert.equal(child.foraging.records.length,0)
 p.memory=false;O.update(p,c,a);assert(!c.foraging.records.length)
}
{
 const cross=(x,z=0)=>{
  const old=c.x
  Object.assign(c,spot(x,z))
  O.track(p,c,old)
 }
 const meal=opened=>O.harvest(p,c,{orchard:0,opened})
 meal(30);meal(30);meal(230)
 assert.equal(c.voyage.returns,0)
 cross(-10);cross(-30)
 cross(0,40);cross(30,40);cross(-30,40)
 assert.equal(c.voyage.passed,0)
 cross(-30);cross(-10);cross(10);cross(32)
 cross(10);cross(-10);cross(-35)
 assert.equal(c.voyage.passed,2)
 meal(430);meal(430)
 assert.equal(c.voyage.roundTrips,1);assert.equal(c.voyage.returns,1)
 c.foraging.records.push({});O.migrate(c)
 assert(!c.voyage.visits.length&&!c.foraging.records.length)
 meal(630)
 assert.equal(c.voyage.returns,1)
}
{
 const world=make()
 for(let i=0;i<152;i++)T.advance(world)
 const clone=JSON.parse(JSON.stringify(world))
 for(let i=0;i<9;i++){T.advance(world);T.advance(clone)}
 assert(JSON.stringify(world)===JSON.stringify(clone))
 for(const basin of world.basins){
  for(const [id,b] of basin.orchard.beds.entries())
   assert.equal(b.grown,b.eaten+b.shed+basin.food.filter(f=>f.orchard===id).length)
  for(const o of basin.cells)assert([o.pitch,o.yawRate,o.z,o.e,o.foraging.level].every(Number.isFinite))
 }
}
console.log('Garden uptake, stale scent, memory, departures, crossings, returns and save replay passed')
