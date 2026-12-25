'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),H=require('./habitat'),D=require('./digestion'),M=require('./tasting')
const F=require('./fanout'),W=require('./waters'),L=require('./ledges'),T=require('./passage')
const Course=require('./ledge-trial'),{create}=require('./foresight-study.cjs')
const make=()=>L.enable(W.enable(M.enable(F.enable(create('delta','replay')))))
const w=make(),p=w.basins[0],c=p.cells.find(o=>!o.hunter)
const [wall]=p.ledges.walls
assert(w.basins.every(b=>b.waters.mask===p.waters.mask))
assert.notEqual(W.coating({mask:1},0,.2),W.coating({mask:1},1,.2))
{
 const m=c.mouth
 const a={shear:{},odor:.25,sample:0}
 D.swallow(p,c,a,1,-22)
 assert(!m.coating.support.some(Boolean))
 c.nose.sense[3]=.8
 for(let i=0;i<95&&!m.coating.support.some(Boolean);i++)D.tick(p,c)
 assert(W.recall(m.coating,.25).evidence>.99)
 const choice=(x,mode='local')=>W.decide(m.coating,x,mode,0,.1,0).spit
 assert(choice(.25))
 assert(!choice(.8))
 assert(choice(.8,'pooled'))
 assert(!choice(.25,'naive'))
 assert(!choice(.25,'fixed'))
 for(let i=0;i<24;i++)W.learn(m,{odor:.7,sample:4},.3,.5)
 assert.equal(m.coating.value.length,14)
 M.contact({...p,memory:false},c,{meal:-1})
 assert(!m.coating.support.some(Boolean))
}
const point=(dx,dz,dy=0)=>({x:wall.x+dx,y:wall.y+dy,z:wall.z+dz})
{
 const blocked=(dz,dy)=>H.blocked(point(-45,dz,dy),90,0,8100,0,p.ledges)
 assert(!blocked(0,0))
 assert(blocked(25,0))
 assert(blocked(0,90))
 assert(!blocked(25,120))
 assert(H.blocked(point(0,0),0,0,0,30,p.ledges))
 assert(!H.blocked(point(-45,25),90,0,8100,0))
 for(let dx=-15;dx<=15;dx+=3)for(let dy=-99;dy<=104;dy+=6)for(let dz=-26;dz<=26;dz+=3){
  const loc=point(dx,dz,dy)
  L.resolve(p.ledges,loc,7)
  assert(!L.resolve(p.ledges,loc,7))
  assert(!L.blocked(p.ledges,loc,0,0,0))
 }
 const o={...point(-32,29),a:0}
 assert.equal(L.sense(p.ledges,o,70).offset,null)
 assert.equal(L.sense(p.ledges,o,10),undefined)
 assert.equal(L.sense(p.ledges,{...point(-32,7),a:0},70).offset,-8)
 const fish={...c,...point(-23,28),a:0}
 const food={...point(23,28),kind:0}
 assert(!P.decide({...p,food:[food]},fish).targets.some(t=>!t.cue))
}
{
 const fresh=()=>({...structuredClone(c),x:65,y:70,z:60,a:0,pitch:0,vz:0,yawRate:0})
 const sim={...p,currents:false,forest:null}
 const front=fresh(),back=fresh()
 const f={thrust:.5,pitch:.8,turn:.25,dive:0}
 const b={...f,thrust:-.5}
 P.move(front,f,sim);P.move(back,b,sim)
 assert(front.x>65&&back.x<65)
 assert(front.pitch>0&&front.a>0&&front.yawRate>0)
 assert(front.z>back.z)
 const command={turn:0,thrust:.8,dive:0,targets:[{dist:21,front:-1}]}
 L.motor(back,command)
 assert(command.thrust<0)
 const stopped={...fresh(),...point(-21,30)}
 stopped.body.vx=2
 P.move(stopped,{turn:0,thrust:.9,pitch:0,dive:0},sim)
 assert.equal(stopped.x,wall.x-20)
 assert.equal(stopped.body.vx,0)
 assert(stopped.rim.back>0)
 const retreat={turn:0,thrust:.6,dive:0}
 L.motor(stopped,retreat)
 assert(retreat.thrust<0)
 P.move(stopped,retreat,sim)
 assert(stopped.x<wall.x-20)
 const child={id:15000}
 L.hatch(child,stopped)
 assert(!child.rim.back&&!child.rim.memory.some(Number.isFinite))
 assert.notDeepEqual(child.rim.genes,stopped.rim.genes)
}
{
 const before=JSON.stringify(w)
 const trials=Course.compare(p,c,p.ledges.walls,0,34,true)
 assert(trials[1].done&&trials[1].recalled)
 assert(!trials[0].recalled)
 assert(before===JSON.stringify(w))
}
{
 const w=make()
 for(let t=0;t<96;t++)T.advance(w)
 const other=JSON.parse(JSON.stringify(w))
 for(let t=0;t<8;t++){T.advance(w);T.advance(other)}
 assert(JSON.stringify(w)===JSON.stringify(other))
 for(const b of w.basins){
  for(const o of b.cells){
   assert([o.x,o.y,o.z,o.pitch,o.yawRate,o.e].every(Number.isFinite))
   assert(!L.resolve(b.ledges,o,7))
  }
  for(const f of b.food)assert(!L.resolve(b.ledges,f,3))
 }
}
console.log('Scent credit, solid arches, sight lines, thrust, pitch, yaw, retreat, course purity and save replay passed')
