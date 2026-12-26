'use strict'
process.env.COLONY_WIDTH='1440'
const assert=require('node:assert/strict')
const F=require('./frontier'),P=require('./pond'),D=require('./digestion'),L=require('./life-history'),W=require('./food-web')
const w=F.start('delta','loop'),source=w.basins[0]
const initial=w.basins.map(p=>p.web.opening)
for(const mode of ['legacy','choice','mysids','swarm','once']){
 const other=F.start('delta',mode)
 assert.deepEqual(other.basins.map(p=>p.web.opening),initial)
 for(const [i,p] of other.basins.entries()){
  assert(Math.abs(W.audit(p).error)<1e-5)
  assert.deepEqual(p.cells.map(c=>c.id),w.basins[i].cells.map(c=>c.id))
  if(mode==='legacy')assert(!p.life100)
  else assert.equal(p.life100.depth,+(mode==='once'))
  if(mode==='once')assert.deepEqual(p.cells[0].loop100.genes,w.basins[i].cells[0].loop100.genes)
 }
}
function meal(age,mysid){
 const p=structuredClone(source),c=p.cells.find(c=>c.hunter)
 const pod=p.food.find(f=>f.pod&&!!f.pod.mysid===mysid)
 p.cells=[c];p.food=[pod];p.web.shoal.fish=[]
 Object.assign(c,{x:1000,y:340,z:20,a:0,age})
 Object.assign(pod,{x:1008,y:340,z:20})
 const before=JSON.stringify(c),a=P.decide(p,c)
 assert.equal(JSON.stringify(c),before)
 assert.equal(a.meal,0)
 assert.equal(a.targets[0].prey100,+mysid)
 assert.equal(a.loopCode.length,8)
 assert(a.loopCode.every(Number.isFinite))
 return {p,c,a}
}
for(const age of [179,180,700])for(const type of [true,false])meal(age,type)
{
 const {p,c,a}=meal(700,true)
 const same=structuredClone(c)
 a.prey100=1
 D.swallow(p,c,a,4,26)
 c.gut.packets.at(-1).organic=26
 for(let t=0;t<30;t++)D.tick(p,c)
 assert.deepEqual(c.loop100.w,same.loop100.w)
 assert.deepEqual(c.diet100.w,[0,0,0,0])
 for(let t=0;t<75;t++)D.tick(p,c)
 assert(c.diet100.w[1]>0)
 assert(c.loop100.w.some(Boolean))
 assert.equal(c.loop100.lessons,1)
 const child={id:c.id+1,hunter:true}
 L.hatch(p,child,c)
 assert(child.loop100.w.every(x=>x===0)&&child.diet100.w.every(x=>x===0))
 assert(child.loop100.genes!==c.loop100.genes)
 assert(child.loop100.genes.filter((x,i)=>x===c.loop100.genes[i]).length>300)
 assert(same.loop100.w.every(x=>x===0))
 p.memory=false
 L.commit(p,c,a)
 assert(c.loop100.w.every(x=>x===0)&&c.diet100.w.every(x=>x===0))
}
{
 const {p,c}=meal(700,false)
 const test=[{strength:.4,side:.2,front:.6,z:2,dist:15,taste:.36},{strength:.5,side:-.3,front:.6,z:0,dist:12,taste:.1}]
 function view(depth,targets=test){
  const out=structuredClone(targets)
  L.loop.compare(c,out,depth,c.memory)
  return out.map(t=>t.loopBias)
 }
 const twice=view(2)
 assert.notDeepEqual(twice,view(1))
 assert.notEqual(twice[0],view(2,test.slice(0,1))[0])
 const swap=view(2,test.slice().reverse())
 assert(Math.abs(twice[0]-swap[1])<1e-10)
 const before=JSON.stringify(c.loop100)
 assert.deepEqual(view(2),twice)
 assert.equal(JSON.stringify(c.loop100),before)
 const peer=structuredClone(c)
 c.morph100.female=true;peer.morph100.female=false
 c.age=peer.age=30
 assert.deepEqual(L.appearance(p,c),L.appearance(p,peer))
 c.age=peer.age=700
 c.body.hunger=peer.body.hunger=.1
 assert(L.appearance(p,c).belly>L.appearance(p,peer).belly)
 assert(L.appearance(p,peer).tint>L.appearance(p,c).tint)
 peer.x+=12;peer.id++
 p.cells.push(peer)
 const a=P.decide(p,c)
 assert(a.scene100.compatible)
 L.commit(p,c,a)
 assert(c.morph100.near===1&&c.morph100.flash>0)
 assert.equal(c.loop100.passes,2)
}
console.log('Matched energy, lifelong prey, private delayed learning, inheritance, erasure, shared passes, target context, maturity and displays passed')
// v99 saves had no ocean.mode. Discovering a region must not upgrade them.
{
 const old=F.start('delta','legacy')
 delete old.ocean.mode
 const c=old.basins[0].cells[0]
 assert(!F.discover(old,274,73).life100)
 assert.equal(F.discover(w,274,73).life100.depth,2)
 assert(!old.basins[0].life100&&!c.loop100)
 const p=structuredClone(source)
 P.setPredation(p,false)
 for(const fish of p.cells)assert(Number.isFinite(P.decide(p,fish).turn))
 P.setPredation(p,true)
 for(const fish of p.cells)assert(Number.isFinite(P.decide(p,fish).turn))
}
