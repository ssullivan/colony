'use strict'
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs')
const F=require('./fanout'),D=require('./digestion'),P=require('./pond'),M=require('./tasting')
const T=require('./passage'),R=require('./regions'),K=require('./relearning')
const make=mode=>M.enable(F.enable(create('taste-check','replay')),mode)
const w=make(),p=w.basins[0],c=p.cells.find(o=>!o.hunter)
assert(w.basins.every(b=>b.tasting&&b.cells.every(o=>o.mouth)))
const before=structuredClone(c.mouth)
M.enable(w)
assert.deepEqual(c.mouth,before)
const food={x:55,y:55,z:25,kind:2}
M.coat(p,food);K.condition(p,food)
assert.equal(food.film,.72)
assert.equal(food.payload,-12)
p.regions[0].state=1
M.coat(p,food);K.condition(p,food)
assert((.72-food.film)/(.72-.19)>(food.payload+12)/54)
p.regions[0].state=0
for(const f of [{hand:true},{sifted:0},{mineral:true},{bud:0}])assert(!M.ordinary({...food,...f}))
const meal={x:c.x,y:c.y,z:c.z,kind:1,film:1,payload:42}
p.food=[meal]
const start=JSON.stringify(p),a=P.decide(p,c)
assert.equal(a.meal,0)
assert.equal(a.mouthPrior,0)
assert.equal(JSON.stringify(p),start)
// Neither sight nor oral decision can read the core value.
const alt=structuredClone(c),other=P.decide(p,alt)
meal.payload=-12
assert.deepEqual(P.decide(p,alt),other)
// Neither a visual scan nor a real contact may inspect the energy field.
p.food=[new Proxy({...meal},{get(target,key){
 if(key==='payload')throw Error('Nutritional value leaked into a decision')
 return target[key]
}})]
const copy=structuredClone(c),blind=P.decide(p,copy)
M.contact(p,copy,blind)
assert.equal(blind.meal,-1)
p.food=[meal]
const oxygen=c.air,energy=c.e,stock=p.regions[R.zone(c)].stock
const location=[meal.x,meal.y]
M.contact(p,c,a)
assert.equal(a.meal,-1)
assert.equal(c.e,energy-M.fee)
assert.equal(c.air,oxygen)
assert.equal(p.regions[R.zone(c)].stock,stock)
assert.equal(p.food.length,1)
assert.notDeepEqual([meal.x,meal.y],location)
assert(!c.gut.packets.length&&!c.palate.traces.length)
assert.equal(P.decide(p,c).meal,-1)
meal.payload=42
M.contact(p,alt,other)
assert.deepEqual(c.mouth,alt.mouth)
assert.equal(other.meal,-1)
assert.equal(M.approach(c,1,0),null)
c.age+=24
assert(M.approach(c,1,0)<0)
c.age+=76
assert.equal(M.approach(c,1,0),0)
const prior=c.e,n=p.tasting.samples
M.contact(p,c,{meal:0,mouthPrior:.7})
assert.equal(c.e,prior)
assert.equal(p.tasting.samples,n)
assert.equal(p.tasting.skip,1)
M.contact(p,c,{meal:-1,mouthPrior:0})
assert.equal(p.tasting.samples,n)
meal.film=0
const eat={meal:0,mouthPrior:0,shear:{}}
M.contact(p,c,eat)
assert.equal(eat.meal,0)
assert(eat.sample<=1)
D.swallow(p,c,eat,1,-18)
const flavor=require('./flavor')
const feedback=()=>M.evidence(c.mouth.contact,eat.sample)
assert.equal(feedback(),0)
for(let t=0;t<100&&!feedback();t++){c.age++;D.tick(p,c)}
assert.equal(feedback(),1)
const total=flavor.read(c.mouth.contact,eat.sample,1)
assert(Math.abs(total-M.view(c.mouth).lesson.signal)<1e-12)
assert(total<0)
assert.equal(M.view(c.mouth).lesson.kind,1)
const weights=structuredClone(c.mouth.contact)
assert(!M.decide(.3,.99,weights,3).spit)
assert(M.decide(.3,.02,weights,3).spit)
assert(M.decide(0,0,weights,3).spit)
flavor.add(weights,3,1);flavor.add(weights,3,1,1)
assert(!M.decide(0,0,weights,3).spit)
M.learn({tasting:{mode:'reflex'}},c,{sample:3},1,1)
assert.equal(M.evidence(c.mouth.contact,3),0)
const child={id:500}
M.hatch(p,child)
assert(!M.view(child.mouth).log.length&&!child.mouth.contact.flat().some(Boolean))
p.memory=false
M.contact(p,c,{meal:-1})
assert.deepEqual(c.mouth.contact,child.mouth.contact)
assert.equal(M.view(c.mouth).log.length,0)
assert.equal(M.view(c.mouth).lesson,null)
// Full step, including physical retention, patch stocks and a birth.
{
 const w=make(),p=w.basins[0],c=p.cells.find(o=>!o.hunter)
 p.cells=[c];p.supply=0;c.due=1
 const f={kind:0,x:c.x,y:c.y,z:c.z,site:0,film:1,payload:-16,expires:100}
 p.food=[f]
 const stock=p.regions[0].stock
 P.step(p)
 assert.equal(p.tasting.spit,1)
 assert.equal(p.regions[0].stock,stock)
 assert.equal(p.food[0],f)
 assert(!c.gut.packets.length)
 assert.equal(p.cells.length,2)
 assert.deepEqual(p.cells[1].mouth.contact,child.mouth.contact)
 assert.equal(M.view(p.cells[1].mouth).log.length,0)
}
{
 const w=make()
 for(let i=0;i<45;i++)T.advance(w)
 assert(w.basins.some(b=>b.tasting.samples))
 const restored=JSON.parse(JSON.stringify(w))
 for(let i=0;i<10;i++){T.advance(w);T.advance(restored)}
 assert(JSON.stringify(restored)===JSON.stringify(w))
}
console.log('Coating, blind decisions, physical rejection, delayed learning, hunger, birth and reload passed')
