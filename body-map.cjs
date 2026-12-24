'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),Pain=require('./pain'),G=require('./pursuit'),N=require('./nursery')
const T=require('./passage'),L=require('./ledges'),C=require('./column'),D=require('./digestion')
const study=require('./pursuit-study.cjs')
const make=()=>require('./reach.cjs').habitat('delta')
const w=Pain.enable(G.enable(make(),'blend')),p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
function clean(){
 const c=structuredClone(fish)
 c.pitch=0;c.a=0;c.vz=0;c.body.vx=c.body.vy=0
 return c
}
const axes=[[1,0,0],[-1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]]
for(const [k,v] of axes.entries()){
 const c=clean()
 Pain.strike(c,...v,.3)
 assert.equal(c.pain.hits,0)
 Pain.strike(c,...v,2.8)
 assert.equal(c.pain.levels[k],1)
 assert.equal(c.pain.levels.reduce((x,y)=>x+y,0),1)
 const sore=c.pain.sore[k]
 for(let i=0;i<12;i++)Pain.tick(c)
 assert(c.pain.acute[k]<sore&&c.pain.sore[k]>0)
 for(let i=0;i<350;i++)Pain.tick(c)
 assert.equal(c.pain.levels[k],0)
}
{
 const c=clean()
 c.a=Math.PI/2
 Pain.strike(c,1,0,0,2.5)
 assert.equal(c.pain.levels[2],1)
 c.pitch=.7
 Pain.strike(c,0,0,1,2.5)
 assert(c.pain.levels[0]>0&&c.pain.levels[5]>c.pain.levels[0])
 const child={id:200}
 Pain.hatch(child,c)
 assert.notDeepEqual(child.pain.wires,c.pain.wires)
 assert(!child.pain.levels.some(Boolean))
 const h=p.cells.find(o=>o.hunter)
 const attacker=structuredClone(h)
 Pain.defend(attacker,c)
 assert(attacker.pain.levels[0]>.5&&c.pain.hits===3)
}
{
 const c=clean(),wall=p.ledges.walls[0]
 Object.assign(c,{x:wall.x-19,y:wall.y,z:wall.z+24})
 c.body.vx=2
 assert(L.resolve(p.ledges,c,7))
 assert(c.pain.levels[0]>.6)
 const slide=clean()
 Object.assign(slide,{x:wall.x-19,y:wall.y,z:wall.z+24})
 slide.body.vy=3
 L.resolve(p.ledges,slide,7)
 assert(!slide.pain.hits)
 const floor=clean()
 Object.assign(floor,{x:44,y:65,z:176,vz:2})
 C.swim({...p,sea:structuredClone(p.sea),physiology:{...p.physiology}},floor,{dive:1,thrust:0})
 assert(floor.pain.levels[5]>0)
 c.body.distress=.65;c.gut.nausea=.47
 Pain.tick(c)
 assert.equal(c.pain.levels[6],21/32)
 assert.equal(c.pain.levels[7],15/32)
}
{
 const before=JSON.stringify(w)
 const cmd=k=>{
  const c=clean()
  Pain.pulse(c,k,1)
  const s=Pain.sense(p,c)
  const a={integration:{next:{},sky:{}},turn:0,dive:0,thrust:.45}
  const flee={...a,evade:true},breath={...a,surfacing:true}
  Pain.reflex(flee,s);Pain.reflex(breath,s)
  assert(!flee.withdraw&&!breath.withdraw)
  Pain.reflex(a,s)
  return a
 }
 assert(cmd(0).thrust<0&&cmd(1).thrust>.7)
 assert(cmd(2).turn>.8&&cmd(3).turn<-.8)
 assert(cmd(4).dive>.8&&cmd(5).dive<-.8)
 assert(cmd(6).dive<-.8&&!cmd(7).withdraw)
 const left=clean(),right=clean()
 Pain.pulse(left,2,1);Pain.pulse(right,3,1)
 const pool={...p,pain:{mode:'pooled'}}
 assert.deepEqual(Pain.sense(pool,left),Pain.sense(pool,right))
 const probe=s=>P.decide({...p,cells:[s],predation:false,food:[]},s)
 const a=probe(left),b=probe(right)
 assert.notDeepEqual(a.nerves,b.nerves)
 assert.notDeepEqual(a.integration.state,b.integration.state)
 assert.notDeepEqual(a.deep.features,b.deep.features)
 assert(!Pain.sense({...p,pain:{mode:'silent'}},left))
 assert(before===JSON.stringify(w))
}
{
 const c=clean()
 const target={front:.6,side:.8,z:14,dist:42,taste:.1}
 const obs=G.view(target)
 assert.deepEqual(G.view({...target,x:812,y:241,payload:-100,kind:0}),obs)
 assert.deepEqual(G.view({...target,dist:42.2,z:14.1}),obs)
 const proto={turn:0,thrust:.1,dive:0,targets:[target],meal:-1,integration:{next:{},sky:{}}}
 const tank={...p,pursuit:{mode:'aim'}}
 for(const flag of ['evade','rest','relay','surfacing','route','alarm']){
  const a={...proto,[flag]:true}
  G.plan(tank,c,a);assert(!a.pursuit)
 }
 const a={...proto,policy:{},choice:{}}
 G.plan(tank,c,a)
 assert(a.pursuit&&a.turn>0&&a.dive>0&&!a.policy&&!a.choice)
 const r={...proto}
 G.plan({...p,pursuit:{mode:'random'}},c,r)
 assert.equal(r.thrust,a.thrust)
 assert.equal(Math.abs(r.dive),Math.abs(a.dive))
 assert.equal(Math.abs(r.turn),Math.abs(a.turn))
 const f=study.life(c),food={payload:22},s={kind:1,water:[.1,.2,.1,.4],pressure:.55}
 const bite=study.contact(f,food,1,s,.2),trace={left:0},q={value:22}
 study.reaction(f,[q],[trace],new Map([[q,{trace,r:bite}]]),62)
 assert.equal(f.clean,1)
 study.contact(f,food,100,s,.2)
 study.contact(f,{...food},105,s,.2)
 study.contact(f,{...food},110,s,.2)
 study.contact(f,{...food},160,{...s,pressure:.9},.2)
 study.contact(f,{payload:-3},240,s,.2)
 assert.equal(f.reuse,2);assert.equal(f.valid,1);assert.equal(f.repeatParticle,1)
 assert.equal(D.absorption,12)
}
{
 const fresh=N.seed(make(),'haven')
 assert.throws(()=>N.seed(fresh,'small'))
 for(const [i,b] of fresh.basins.entries()){
  assert.equal(b.start.n,21);assert.equal(b.cells.filter(c=>c.hunter).length,3)
  for(const c of b.cells)assert.deepEqual(c.brain,w.basins[i].cells.find(j=>j.id===c.id).brain)
 }
 G.enable(Pain.enable(fresh),'aim')
 for(let i=0;i<340;i++)T.advance(fresh)
 const restored=JSON.parse(JSON.stringify(fresh))
 for(let i=0;i<8;i++){T.advance(fresh);T.advance(restored)}
 assert(JSON.stringify(fresh)===JSON.stringify(restored))
 for(const b of fresh.basins)for(const c of b.cells){
  assert(c.pain.levels.every(x=>x>=0&&x<=1))
  assert(Number.isFinite(c.e)&&Number.isFinite(c.z))
 }
}
console.log('Contact geometry, severity, recovery, danger priority, neural projections, pursuit, lessons, cohort and replay passed')
