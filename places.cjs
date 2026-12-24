'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
const Body=require('./body'),B=require('./sea'),E=require('./expectations'),N=require('./places')
const K=require('./kelp'),C=require('./column')
function make(){
 const p=P.pond('delta',true,'deep','column',true,true)
 P.setPredation(p,true)
 return N.enable(E.enable(Body.enable(B.enable(S.enable(I.enable(L.enable(p)))))))
}
{
 const c={}
 N.hatch(c)
 const m=c.places
 const view=[{kind:0,front:32,side:8}]
 N.remember(m,10,'meal',.3,view,1)
 const r=m.records[0]
 assert.deepEqual(Object.keys(r).sort(),['anchors','at','front','kind','pressure','quality','side','uncertainty'])
 N.integrate(m,0,10,0)
 assert.equal(r.front,-10)
 N.integrate(m,Math.PI/2,0,0)
 assert(Math.abs(r.side-10)<.05&&Math.abs(r.front)<.05)
 assert(Math.abs(r.anchors[0].side+32)<.1)
 assert.equal(view[0].front,32)
 const drift={...r,side:45,uncertainty:24}
 const seen=[{kind:0,front:8,side:-22}]
 const fix=N.locate(drift,seen,true)
 assert(fix.fixed&&Math.abs(fix.side-10)<9)
 assert.equal(N.locate(drift,seen,false).side,45)
 assert.equal(N.locate(drift,[],true).side,45)
 assert(!N.locate(drift,[{...seen[0],kind:2}],true).fixed)
 assert(!N.locate(drift,[...seen,...seen],true).fixed)
 assert(!N.locate(drift,[{...seen[0],side:190}],true).fixed)
 for(let t=20;t<30;t++){
  N.integrate(m,0,40,0)
  N.remember(m,t,'meal',.5,[],1)
 }
 assert.equal(m.records.length,6)
 assert.equal(m.records.at(-1).at,24)
}
{
 const p=make(),c=p.cells[0]
 p.predation=false;p.food=[];p.cells=[c];p.t=240
 const b=c.body,m=c.places
 b.hunger=.9;c.strategy={delay:65,trust:.7}
 N.remember(m,1,'meal',b.pressure,[],1)
 m.records[0].side=75
 c.sites={w:{x:c.x+50,y:c.y,z:180*b.pressure,t:1}}
 const before=structuredClone(p),route=P.decide(p,c)
 assert.deepEqual(p,before)
 assert.equal(route.route.kind,'meal')
 assert(route.targets[0].route&&!route.integration.sky.on)
 const none=P.decide({...p,navigation:{...p.navigation,mode:'none'}},c)
 assert.equal(none.targets.length,0)
 assert.notDeepEqual(route.inputs,none.inputs)
 assert.notDeepEqual(route.integration.state,none.integration.state)
 assert.notDeepEqual(route.deep.features,none.deep.features)
 assert(!P.decide({...p,memory:false},c).route)
 assert(!P.decide({...p,routes:false},c).route)
 assert(!P.decide(p,c,undefined,0).route)
 const a={pressure:b.pressure,view:[],breath:.7,ache:.1}
 N.update(p,c,a,c.a)
 N.update(p,c,{...a,breath:.1,ache:0},c.a)
 assert.equal(m.records[0].kind,'relief')
 m.records[0].front=90;b.hunger=0;b.breath=.85
 p.t+=50
 assert.equal(P.decide(p,c).route.kind,'relief')
 p.t+=1000
 N.update(p,c,a,c.a)
 assert.equal(m.records.length,0)
}
{
 const p=make(),c=p.cells[0],bed=p.forest.beds[0]
 Object.assign(c,{x:bed.x,y:bed.y,z:105,a:0})
 assert(K.density(p,c)>.4)
 assert(C.sight(p,c,140)<C.sight({...p,forest:null},c,140))
 const views=K.glimpse(p,c,130)
 assert.deepEqual(Object.keys(views[0]).sort(),['front','kind','side'])
 assert.equal(views[0].kind,bed.kind)
 const old=structuredClone(p)
 old.forest=null
 p.t=old.t=8
 B.tick(p);B.tick(old)
 assert.notDeepEqual(p.sea.oxygen,old.sea.oxygen)
 assert.notDeepEqual(p.sea.nutrients,old.sea.nutrients)
 assert.notDeepEqual(p.sea.debris,old.sea.debris)
}
{
 const p=make(),c=p.cells[0]
 c.due=1
 N.remember(c.places,0,'meal',.4,[],1)
 P.step(p)
 assert.equal(p.cells.find(o=>o.parent===c.id).places.records.length,0)
 for(let i=0;i<270;i++)P.step(p)
 assert(p.navigation.stored>0&&p.navigation.corrections>0&&p.navigation.guided>0)
 assert(p.cells.every(c=>c.places.records.length<=6&&!c.sites))
 const copy=JSON.parse(JSON.stringify(p))
 for(let i=0;i<35;i++){P.step(p);P.step(copy)}
 assert.equal(JSON.stringify(copy)===JSON.stringify(p),true)
}
console.log('Place learning, cue ambiguity, drift, neural pathways, relief, kelp, inheritance and save replay passed')
