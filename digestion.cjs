'use strict'
const assert=require('node:assert/strict')
const {create}=require('./passage-study.cjs'),P=require('./pond'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),D=require('./digestion')
const C=require('./column'),K=require('./kelp'),S=require('./sea'),B=require('./body')
const setup=()=>D.enable(J.enable(U.enable(create('delta',true))))
const same=assert.deepEqual
const bite=(p,c,value,kind=0,arm=1)=>{
 const a={shear:{choice:{arm}}}
 D.swallow(p,c,a,kind,value)
 return a
}
const wait=(p,c,n)=>{for(let k=0;k<n;k++)D.tick(p,c)}
{
 const p=setup().basins[0],c=p.cells.find(c=>!c.hunter)
 const warm={x:400,y:180,z:18,e:80}
 Object.assign(c,warm)
 const start=P.decide(p,c)
 const q=structuredClone(p),d=q.cells.find(x=>x.id===c.id)
 same(bite(p,c,38),bite(q,d,-16))
 assert.equal(c.e,80)
 const fed=P.decide(p,c)
 assert.notDeepEqual(fed.deep,start.deep)
 assert.notDeepEqual(fed.integration.state,start.integration.state)
 const cold=structuredClone(c)
 cold.z=156
 for(let t=0;t<100;t++){
  same(P.decide(p,c),P.decide(q,d))
  same(c.palate,d.palate)
  assert.equal(c.e,80)
  D.tick(p,c);D.tick(q,d)
  if(c.palate.samples)break
 }
 assert(c.gut.relief>0&&d.gut.nausea>0)
 assert(c.palate.advisers[1]>0&&d.palate.advisers[1]<0)
 assert(J.choose(p,c,0).odds[1]>J.choose(q,d,0).odds[1])
 assert.equal(c.palate.isolated,1)
 const lag=p.digestion.lag
 assert(Math.abs(c.palate.delay-lag)<Math.abs(c.palate.genes[0]-lag))
 wait(p,c,11);wait(q,d,11)
 assert.equal(c.gut.full,0)
 assert(Math.abs(c.e-118)<1e-9&&Math.abs(d.e-64)<1e-9)
 wait(p,cold,lag)
 assert.equal(cold.e,80)
 wait(p,cold,100)
 assert(Math.abs(cold.e-118)<1e-9)
 const child={id:123456}
 D.hatch(p,child,c)
 assert.equal(child.palate.samples,0)
 assert.deepEqual(child.palate.traces,[])
 assert.equal(child.gut.full,0)
 assert(child.gut.nerves.every(([k,v])=>k>=0&&k<=2&&Math.abs(v)<=1))
 assert(child.palate.genes.every((v,i)=>Math.abs(v-c.palate.genes[i])<=[6.25,1.93,.055][i]))
}
{
 const p=setup().basins[0],c=p.cells[0],m=c.palate
 m.delay=60
 D.remember(m,0,.25,0)
 for(let i=0;i<30;i++)D.advance(m)
 D.remember(m,1,.25,1)
 for(let i=0;i<30;i++)D.advance(m)
 assert.equal(D.assign(m,'latest')[0].r.kind,1)
 assert.equal(D.assign(m,'fifo')[0].r.kind,0)
 assert.equal(D.assign(m,'none').length,0)
 const credit=D.feel(m,-1,'trace')
 assert(credit[0].share>.6)
 assert(Math.abs(credit[0].share+credit[1].share-1)<1e-12)
 assert.equal(m.isolated,0)
 for(let i=0;i<D.lifetime;i++)D.advance(m)
 assert.equal(m.traces.length,0)
 for(const flag of ['frozen','memory','reinforce']){
  const q=structuredClone(p),d=q.cells[1]
  q[flag]=flag==='frozen'
  bite(q,d,-16);wait(q,d,125)
  assert.equal(d.palate.samples,0)
  assert.equal(d.gut.full,0)
  assert.equal(q.digestion.meals,1)
 }
 const d=p.cells[2]
 bite(p,d,-16);bite(p,d,38,1)
 for(const r of d.gut.packets)r.remaining=.1
 D.tick(p,d)
 assert.equal(p.digestion.ambiguous,1)
 assert.equal(d.palate.samples,1)
 assert(d.gut.relief>0&&d.gut.nausea===0)
}
{
 const p=setup().basins[0],c=p.cells.find(c=>!c.hunter)
 p.cells=[c]
 p.food=[{x:c.x,y:c.y,z:c.z,kind:1}]
 c.body.hunger=.4
 assert.equal(P.decide(p,c).meal,0)
 require('./flavor').train(c.palate.flavor,1,-.9,1)
 assert.equal(P.decide(p,c).meal,-1)
 c.body.hunger=.9
 assert.equal(P.decide(p,c).meal,0)
 for(let i=0;i<D.capacity;i++)bite(p,c,-16)
 assert.equal(P.decide(p,c).meal,-1)
 const d=structuredClone(c)
 d.gut.full=0;c.e=d.e=55
 B.exchange(p,c,{thrust:0},0,0);B.exchange(p,d,{thrust:0},0,0)
 assert(c.body.hunger<d.body.hunger)
}
{
 const w=setup(),[a,b]=w.basins,c=a.cells[0]
 a.cells=[c];b.cells=[];a.t=b.t=124
 for(const key of ['x','y','z'])c[key]=a.basin[key]
 bite(a,c,30,4)
 T.advance(w)
 assert.equal(b.cells[0],c)
 assert.equal(c.gut.packets[0].age,1)
 assert.equal(c.palate.traces[0].age,1)
 const copy=JSON.parse(JSON.stringify(w))
 for(let i=0;i<90;i++){T.advance(w);T.advance(copy)}
 same(JSON.parse(JSON.stringify(w)),JSON.parse(JSON.stringify(copy)))
 assert(c.palate.samples>0)
}
{
 const w=setup(),p=w.basins[0]
 K.garden(p)
 const q=structuredClone(p)
 q.weather.light=0
 for(let i=0;i<24;i++)K.cycle(q,S)
 assert.equal(q.forest.garden.grown,0)
 p.weather.light=1
 for(let i=0;i<24;i++)K.cycle(p,S)
 const buds=p.food.filter(f=>f.bud!=null)
 assert(buds.length>0&&buds.length<=4*p.forest.beds.length)
 const f=buds[0],old={...f}
 C.drift(p,f)
 same(f,old)
 const c=p.cells.find(c=>!c.hunter)
 p.cells=[c]
 Object.assign(c,{x:f.x,y:f.y,z:f.z})
 P.step(p)
 assert.equal(c.palate.traces[0].kind,5)
 assert.equal(p.forest.garden.eaten,1)
 assert.equal(c.gut.packets[0].value,26)
 p.t=f.expires
 K.cycle(p,S)
 assert.equal(p.forest.garden.shed,buds.length-1)
}
console.log('Delayed energy, sensory isolation, neural input, attribution, appetite, controls, inheritance, migration, save replay and kelp passed')
