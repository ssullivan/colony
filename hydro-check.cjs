'use strict'
const assert=require('node:assert/strict')
const H=require('./hydro'),C=require('./column'),B=require('./body'),P=require('./pond')
const Path=require('./passage'),Pain=require('./pain'),{setup}=require('./longevity-study.cjs')
const eq=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' differs from '+y)
const still={x:0,y:0,z:0},flow={x:.6,y:-.7,z:.21}
const coast=(v,u=still)=>H.integrate(v,u,.1,.4,.65,0,0,0)
const v={x:1.3,y:-.2,z:-1.4}
const drift=coast(flow,flow),rest=coast(v)
const translated=coast({x:v.x+flow.x,y:v.y+flow.y,z:v.z+flow.z},flow)
for(const k of ['x','y','z']){
 eq(drift[k],flow[k])
 eq(translated[k],rest[k]+flow[k])
}
const norm=q=>Math.hypot(q.x,q.y,q.z)
assert(norm(rest)<norm(v))
let b=still
for(let i=0;i<150;i++)b=H.integrate(b,still,0,0,0,2.75,0,0)
eq(b.x,2.75)
for(let i=0;i<96;i++)b=H.integrate(b,still,0,0,0,-1.5,0,0)
eq(b.x,-1.5)
const up=H.integrate(still,still,0,-.5,0,2,0,0)
eq(up.z/up.x,Math.tan(-.5))
const bank=H.integrate(still,still,0,.4,.7,0,1,0)
eq(bank.x/bank.z,-Math.tan(.4))
assert(bank.y<0&&bank.z>0)
assert(H.buoyancy(.5,45,90)>0&&H.buoyancy(.5,90,45)<0)
const side=H.integrate(still,{x:1,y:0,z:0},Math.PI/2,0,0,0,0,0)
const nose=H.integrate(still,{x:1,y:0,z:0},0,0,0,0,0,0)
assert(0<nose.x&&nose.x<side.x&&side.x<1)
const skin=H.receptors(null,14,1),dark=H.receptors(skin,8,.04)
assert(dark.warmth<0&&dark.change<0&&dark.contrast<skin.contrast)
assert(H.receptors(null,8,.04).contrast>=dark.contrast)
assert(H.receptors(dark,22,1).change>0)
const w=H.enable(setup('underwater','long'),true),p=w.basins[0]
const c=p.cells.find(c=>!c.hunter)
Object.assign(c,{x:90,y:99,a:0})
p.weather.light=1
// Only the test examiner knows coordinates. Both swimmers see the
// same contact at the same distance, through equal water clarity.
const original=structuredClone(c)
function scene(depth){
 const o=structuredClone(original)
 o.z=depth;o.g[1]=.82;o.diving[5]=.5;o.body.pressure=B.pressure(depth)
 const pool={...p,cells:[o],food:[{x:o.x+120,y:o.y,z:o.z,kind:1}],forest:{...p.forest,beds:[]}}
 pool.sea={...p.sea,algae:p.sea.algae.map(()=>0),debris:p.sea.debris.map(()=>0),transmission:p.sea.transmission.map(()=>1)}
 H.hatch(o,null,pool)
 const initial=JSON.stringify(o),action=P.decide(pool,o)
 assert.equal(initial,JSON.stringify(o))
 return {o,action,range:C.sight(pool,o,32+128*o.g[1])}
}
const high=scene(10),low=scene(155)
assert(high.o.body.pressure<low.o.body.pressure)
assert(high.range>120&&low.range<120)
assert(high.action.targets.some(t=>t.x===120)&&!low.action.targets.some(t=>t.x===120))
const temp=C.temperature(high.o,p)
assert(Math.abs(temp-C.temperature(high.o,{...p,t:p.t+200}))>1)
const raw=P.decide(p,c)
c.hydro.flow[1]=.8
const wet=P.decide(p,c)
assert.notDeepEqual(wet.deep.features,raw.deep.features)
assert.notDeepEqual(wet.integration.state,raw.integration.state)
const hurt={id:42,a:0,pitch:0,roll:Math.PI/2,hydro:{}}
Pain.hatch(hurt)
Pain.strike(hurt,0,0,1,2)
assert(hurt.pain.levels[3]>.5&&hurt.pain.levels[5]===0)
const copy=JSON.parse(JSON.stringify(w))
for(let i=0;i<5;i++){Path.advance(w);Path.advance(copy)}
assert(JSON.stringify(w)===JSON.stringify(copy))
console.log('Drag, drift, trim, reverse, pitch, bank, skin, both brains, touch and replay passed')
console.log('Range',high.range,low.range,'first current response',nose.x,side.x)
