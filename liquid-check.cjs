'use strict'
const assert=require('node:assert/strict')
const E=require('./expanse-check.cjs'),L=require('./liquid'),T=require('./passage'),H=require('./hydro')
const B=require('./body'),P=require('./pond'),N=require('./places'),R=require('./habitat'),F=require('./food-web')
const w=E.start('long',true,'sound','fork','tracks')
H.optic.enable(w,'split');require('./ledges').enableBank(w)
L.enable(w)
const p=w.basins[0],c=p.cells.find(o=>!o.hunter)
const g=L.grid(p),v=p.liquid.v
const sample=(x,y,z)=>L.sample(p,{x,y,z})
for(const k of ['x','y','z'])assert(Math.abs(sample(-13,66,87)[k]-sample(L.X*30-13,786,87)[k])<1e-12)
assert.equal(sample(142,73,0).z,0)
assert.equal(sample(142,73,180).z,0)
const closed=()=>{
 for(const [k,mask] of g.mask.entries())for(let i=0;i<L.N;i++)if(!mask[i])assert.equal(v[k][i]===0,true)
}
closed()
const rms=p.liquid.residual
assert(rms.after<.1*rms.before)
const center={x:135,y:300,z:75,a:0,pitch:0,stroke:.4}
const u0=L.sample(p,center)
const quiet=structuredClone(p)
for(let i=0;i<4;i++)L.kick(p,center,{thrust:.9,dive:.2})
assert.deepEqual(L.sample(p,center),u0)
L.solve(p);L.solve(quiet);closed()
const a=H.water(p,center),b=H.water(quiet,center)
assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>.005)
assert.deepEqual(H.water({...p,currents:false},center),{x:0,y:0,z:0})
// A passive meal and a drifting swimmer both respond to the same jet.
const drift=require('./column').drift
const meal={x:center.x,y:center.y,z:center.z,kind:0}
drift(p,meal)
assert(Math.hypot(meal.x-center.x-a.x,meal.y-center.y-a.y,meal.z-center.z+.09-a.z)<1e-10)
const coast=basin=>{
 const o=structuredClone(c)
 Object.assign(o,center)
 Object.assign(o.body,{vx:0,vy:0})
 o.vz=0
 H.move(basin,o,{thrust:0,dive:0,view:[]},0)
 return [o.body.vx,o.body.vy,o.vz,...o.hydro.flow]
}
const swim=coast(p),still=coast(quiet)
assert.notDeepEqual(swim.slice(0,3),still.slice(0,3))
assert.notDeepEqual(swim.slice(3),still.slice(3))
p.liquid.wakes=false
L.kick(p,center,{thrust:1,dive:0})
assert.equal(p.liquid.kicks.length,0)
p.liquid.wakes=true
for(let i=0;i<7;i++)T.advance(w)
const copy=JSON.parse(JSON.stringify(w))
for(let i=0;i<8;i++){T.advance(w);T.advance(copy)}
for(const [j,pool] of w.basins.entries()){
 assert.equal(JSON.stringify(pool.liquid)===JSON.stringify(copy.basins[j].liquid),true)
 assert.deepEqual(pool.cells.map(o=>[o.x,o.y,o.z]),copy.basins[j].cells.map(o=>[o.x,o.y,o.z]))
 assert(Math.abs(F.audit(pool).error)<1e-5)
}
// Swimmer presses squarely or obliquely against a vertical wall.
// All contact sensing remains available without the optional skin layer.
const fish=structuredClone(c),wall=p.ledges.walls[0]
const pool={...p,currents:false,liquid:null,film:null,forest:null}
const z=wall.z===52?97:49
Object.assign(fish,{a:0,x:wall.x-20,y:wall.y,z,roll:0,yawRate:0,vz:0,pitch:0})
Object.assign(fish.body,{vx:0,vy:0,pressure:B.pressure(z)})
delete fish.hydro.touch
fish.hydro.trim=z;fish.diving[1]=.5;fish.hydro.eye=H.optic.hatch('split')
N.hatch(fish)
N.remember(fish.places,0,'meal',fish.body.pressure,[],.5)
const r=fish.places.records[0];r.front=47
for(let i=0;i<120;i++){
 const act={view:[],thrust:.9,turn:0,pitch:0,bank:0,dive:0,pressure:fish.body.pressure}
 P.move(fish,act,pool)
 N.update(pool,fish,act,0)
}
assert.equal(r.front,47)
assert.equal(fish.hydro.eye.forward,0)
fish.body.vy=1
P.move(fish,{view:[],thrust:.9,turn:0,pitch:0,bank:0,dive:0},pool)
assert(fish.hydro.eye.side>.2&&fish.hydro.eye.forward===0)
// The same stale meal is protected while out of range or occluded,
// and still weakens if the swimmer has a clear, empty view.
pool.t=100
r.front=15
const act={view:[],range:64,targets:[],pressure:fish.body.pressure}
N.inspect(pool,fish,act,R.blocked)
assert(!act.emptyPlaces)
N.update(pool,fish,act,0)
assert.equal(r.quality,.5)
r.front=-15;r.side=0
const near={...act,range:12}
N.inspect(pool,fish,near,R.blocked);assert(!near.emptyPlaces)
const food={...act,targets:[{x:-15,y:0,z:0}]}
N.inspect(pool,fish,food,R.blocked);assert(!food.emptyPlaces)
N.inspect(pool,fish,act,R.blocked);assert.equal(act.emptyPlaces,1)
N.update(pool,fish,act,0);assert.equal(r.quality,.5*.93)
console.log('Projection, sealed boundaries, wakes, save replay, energy, blocked and sliding fish, visible empty meals passed',rms)
