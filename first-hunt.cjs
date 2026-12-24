'use strict'
const assert=require('node:assert/strict')
const {setup}=require('./longevity-study.cjs')
const Pond=require('./pond'),P=require('./passage'),F=require('./food-web'),S=require('./sea'),D=require('./digestion')
const {census}=require('./copepods.cjs'),G=require('./forage')
const make=opts=>F.enable(setup('longwater-0','long'),opts)
const base=make({pods:true})
const check=p=>assert(Math.abs(F.audit(p).error)<1e-6)
const reset=p=>{p.web.opening=F.audit(p).stock}
const same=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b)
const material=p=>F.audit(p).stock+F.unit*p.sea.nutrients.reduce((a,b)=>a+b,0)
const simple=make({nursery:true})
for(const [j,p] of base.basins.entries()){
 const q=simple.basins[j]
 assert.deepEqual(F.inventory(p),F.inventory(q))
 assert.equal(p.food.length,q.food.length)
 assert.equal(census(p).n,16)
 assert.equal(q.web.flexible,false)
 assert.equal(p.web.flexible,false)
 assert(p.food.filter(f=>f.pod).every(f=>f.kind===0&&F.price(f)===45))
}
assert.throws(()=>make({pods:true,nursery:false}))
assert.throws(()=>make({nursery:true,larger:true}))
assert.throws(()=>make({nursery:true,flexible:true}))
function tank(){
 const p=structuredClone(base.basins[0])
 const h=p.cells.find(c=>c.hunter),g=p.cells.find(c=>!c.hunter)
 const f=p.food.find(o=>o.pod)
 Object.assign(h,{age:179,x:92,y:110,z:30,a:0,e:54})
 Object.assign(g,{age:245,x:99,y:110,z:30,a:0,e:64})
 Object.assign(f,{x:96,y:110,z:30,payload:24,film:0})
 h.body.hunger=.6;g.arms.spines=0
 p.web.pods.founders=1
 p.food=[f];p.supply=0;p.cells=[h]
 return {p,h,g,f}
}
{
 const {p,h,g,f}=tank()
 p.cells.push(g)
 const young=Pond.decide(p,h)
 assert.equal(young.meal,0)
 assert.equal(young.victim,null)
 f.payload=-24
 assert.deepEqual(Pond.decide(p,h),young)
 f.payload=24
 h.age=180
 const adult=Pond.decide(p,h)
 assert.equal(adult.meal,-1)
 assert.equal(adult.victim,g)
 p.web.overlap=true
 assert.equal(Pond.decide(p,h).meal,-1)
 p.cells.pop()
 assert.equal(Pond.decide(p,h).meal,0)
 h.digest=3;assert.equal(Pond.decide(p,h).meal,-1);h.digest=0
 h.age=279;assert.equal(Pond.decide(p,h).meal,0)
 h.age=280;assert.equal(Pond.decide(p,h).meal,-1)
 h.age=179
 for(const fields of [{kind:1},{kind:2},{bud:1},{hand:true},{mineral:true},{ground:0},{site:2},{sifted:1}]){
  p.food=[{...f,...fields}]
  assert.equal(Pond.decide(p,h).meal,-1)
 }
 p.food=[f]
 h.gut.packets=Array(D.capacity).fill({})
 assert.equal(Pond.decide(p,h).meal,-1)
}
{
 // A small animal can supply at most its current tissue. A packet crosses
 // the age boundary in the stomach and starts releasing only after transit.
 const {p,h,f}=tank()
 f.pod.energy=7
 reset(p);Pond.step(p)
 assert.equal(h.age,180);assert.equal(h.planktonMeals,1)
 assert.equal(p.web.plankton,1);assert.equal(census(p).hunter,1)
 assert.equal(census(p).n,0);assert.equal(h.gut.packets[0].organic,7)
 assert.equal(h.gut.packets[0].value,7)
 assert.equal(p.digestion.absorbed,0)
 for(let i=0;i<110;i++){Pond.step(p);check(p)}
 same(p.digestion.absorbed,7)
 assert.equal(census(p).n,0)
}
{
 const {p,g,f}=tank()
 p.cells=[g]
 reset(p);Pond.step(p)
 assert.equal(census(p).grazer,1)
 assert.equal(p.web.plankton,0)
 check(p)
}
{
 const {p,f}=tank()
 const i=S.index(f)
 f.pod.energy=64;p.t=f.pod.next;p.sea.algae[i]=.4
 reset(p)
 const stock=material(p),prev=p.sea.algae[i]
 F.graze(p);check(p);same(material(p),stock)
 const s=census(p)
 assert.equal(s.n,2);assert.equal(s.births,1);assert.equal(s.peakGen,1)
 assert.equal(F.price(p.food[1]),24)
 assert(p.sea.algae[i]<prev)
 same(p.web.heat,2.46)
 same(p.web.waste,s.grazed*.2)
 p.sea.algae[i]=0
 f.pod.energy=.1
 const prior=F.audit(p)
 p.web.opening+=prior.error
 F.graze(p);check(p)
 assert.equal(census(p).deaths,1)
 const child=p.food[0]
 child.expires=p.t+1
 Pond.step(p);check(p)
 assert.equal(census(p).n,0)
 assert.equal(census(p).deaths,2)
 assert(p.web.expired>0)
}
{
 const {p,f}=tank()
 f.pod.energy=66;p.t=120
 p.food.push(...Array.from({length:279},()=>({kind:0})))
 reset(p);F.graze(p);check(p)
 assert.equal(census(p).births,0)
}
{
 // Render reads are pure. Model geometry is independent of local toxins.
 const {p,f}=tank(),snapshot=structuredClone(f)
 const mesh=()=>{const faces=[]
  G.visit(0,true,G.phase(p,f),0,0,0,(...args)=>faces.push(args),f.pod)
  assert(faces.length>120&&faces.flat(2).every(Number.isFinite))
  return faces
 }
 const first=mesh()
 assert.deepEqual(f,snapshot)
 f.payload=-24;assert.deepEqual(first,mesh())
 p.t++;assert.notDeepEqual(first,mesh())
}
{
 const w=structuredClone(base)
 require('./grounds').enable(w)
 for(let i=0;i<145;i++){
  P.advance(w)
  for(const p of w.basins){check(p);census(p)}
 }
 const again=JSON.parse(JSON.stringify(w))
 for(let i=0;i<12;i++){P.advance(w);P.advance(again)}
 assert(JSON.stringify(w)===JSON.stringify(again))
 assert(w.basins.some(p=>p.web.pods.births&&p.web.pods.hunter))
}
console.log('Age boundary, contact rules, taste, delayed absorption, copepod life cycle, energy, material, geometry and save replay passed')
