'use strict'
const assert=require('node:assert/strict')
const {run}=require('./energy-study.cjs'),{setup}=require('./coast-study.cjs')
const T=require('./passage'),P=require('./pond'),temporal=require('./temporal'),gut=require('./digestion')
const original=temporal.costs,swallow=gut.swallow
const w=setup('delta'),p=w.basins[0],h=p.cells.find(c=>c.hunter)
const tray=structuredClone({...p,cells:[h]}),hunter=tray.cells[0]
tray.food=[{x:h.x+1,y:h.y,z:h.z,kind:0}]
assert.equal(P.decide(tray,hunter).meal,-1)
tray.nursery.planktonUntil=320
hunter.age=319
assert.equal(P.decide(tray,hunter).meal,0)
tray.food[0].kind=1
assert.equal(P.decide(tray,hunter).meal,-1)
tray.food[0].kind=0
hunter.age=320
assert.equal(P.decide(tray,hunter).meal,-1)
run('delta',2,true,.5)
assert.equal(temporal.costs,original)
assert.equal(gut.swallow,swallow)
const ticks=120,observed=run('delta',ticks)
for(let t=0;t<ticks;t++)T.advance(w)
const map=new Map(observed.fish.map(f=>[f.id,f]))
for(const c of w.basins.flatMap(b=>b.cells))assert.equal(map.get(c.id).end,c.e)
assert(observed.fish.some(f=>f.total.food>0))
assert(observed.fish.some(f=>f.total.harm>0))
assert(observed.worst<1e-9)
console.log('Plankton restriction, age boundary, observer restoration, digestion and identical reserves passed')
// In the existing food web the juvenile diet ends at 180, whereas
// both species can be hunted immediately after the diet switch.
const foodWeb=require('./food-web')
const fresh=setup('delta')
foodWeb.enable(fresh,{shoal:'learn'})
assert(fresh.basins.every(p=>p.web.shoal.mode==='learn'&&p.web.pods.founders))
const web=structuredClone({...fresh.basins[0],cells:[hunter]}),predator=web.cells[0]
const silver=web.web.shoal.fish[0]
web.web.shoal.fish=[silver]
Object.assign(silver,{x:predator.x+2,y:predator.y,z:predator.z,age:0})
web.food=[{x:predator.x+1,y:predator.y,z:predator.z,kind:0}]
predator.age=179
assert.equal(P.decide(web,predator).meal,0)
predator.age=180
const choice=P.decide(web,predator)
assert.equal(choice.meal,-1)
assert.equal(choice.victim,silver)
const prey=structuredClone(p.cells.find(c=>!c.hunter))
Object.assign(prey,{x:silver.x,y:silver.y,z:silver.z,age:0})
web.web.shoal.fish=[]
web.cells.push(prey)
assert.equal(P.decide(web,predator).victim,prey)
prey.age=320
assert.equal(P.decide(web,predator).victim,prey)
console.log('Both newborn silvers and grazers are eligible prey')
