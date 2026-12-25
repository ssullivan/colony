'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib')
const {seeds}=require('./field-record.cjs'),W=require('./wayfinding'),V=require('./visibility')
const I=require('./imagination'),P=require('./passage'),B=require('./field-weights')
const data=JSON.parse(zlib.gunzipSync(fs.readFileSync('field-v79.json.gz')))
assert.deepEqual([...data.training,...data.test].map(x=>x.seed),seeds)
let windows=0,positives=0
for(const s of data.training)for(const t of s.traces){
 for(let i=0;i+16<t.rows.length;i++)if(t.rows[i][0]<=12){
  windows++;positives+=+t.rows.slice(i+1,i+17).some(r=>r[0]===16)
 }
}
assert.equal(windows,B.samples);assert.equal(positives,B.clearings)
const example=require('./field-examples')[0],m={},stats={scored:0,clearings:0,trendError:0,levelError:0}
function observe(state,row,frozen){
 const [bin,...signals]=row
 const q=V.predict(state.visibility,4*bin,signals)
 V.commit(state,q,stats,frozen)
 return q
}
for(const row of example.rows.slice(0,example.t))observe(m,row,true)
assert(!m.visibility.personal)
const active={}
for(const row of example.rows.slice(0,16))observe(active,row,false)
assert(!active.visibility.personal)
for(const row of example.rows.slice(16))observe(active,row,false)
assert(active.visibility.personal.some(v=>v!==0))
const weights=active.visibility.personal.slice()
V.commit(active,null)
assert.deepEqual(active.visibility.personal,weights)
assert(!active.visibility.past.length)
const w=require('./expanse-check.cjs').start('long',true,'field-check','fork','tracks')
const p=w.basins[0],fish=p.cells.find(c=>!c.hunter)
W.enable(w,'fieldFixed')
assert.equal(w.basins.reduce((n,b)=>n+b.imagination.travel.students,0),93)
const [bin,l,k,d]=example.rows[example.t]
// A controlled transfer. Both receive identical body signals and the
// same live reef. Only one retains its preceding recorded observations.
Object.assign(fish,{x:352,y:435,z:76,a:0,age:250,experience:{motion:{speed:2,turn:.2,steps:8,u:0,v:0}}})
fish.hydro.skin.light=l/64;fish.hydro.skin.contrast=k/64;fish.body.pressure=d/64
fish.imagine.visibility=m.visibility
const erased=structuredClone(fish)
V.commit(erased.imagine,null)
function plan(c){
 const old=JSON.stringify(c)
 const a={route:{kind:'meal',front:140,side:0,vertical:0},range:bin*4,thrust:.65,turn:0,dive:0,meal:-1,
  inputs:[0,0,0],integration:{sky:{hazard:false},next:{}},breath:0}
 I.plan(p,c,a,true)
 assert.equal(JSON.stringify(c),old)
 return a
}
const a=plan(fish),b=plan(erased)
assert(a.visibility.forecast>.5&&b.visibility.forecast<.1)
assert.deepEqual(a.surface,b.surface)
assert(a.journey.blocked&&a.look.age===1&&b.look.skip)
assert(a.thrust<b.thrust)
assert.deepEqual(plan(JSON.parse(JSON.stringify(fish))),a)
I.hatch(p,erased,fish);assert(!erased.imagine.visibility)
W.enable(w,'field')
fish.imagine.visibility=active.visibility
observe(fish.imagine,example.rows[0],true)
for(const basin of w.basins)basin.t=125
P.tide(w)
Object.assign(fish,{x:p.basin.x,y:p.basin.y,z:p.basin.z})
P.exchange(w)
assert(w.basins[1].cells.includes(fish))
assert.deepEqual(fish.imagine.visibility.personal,weights)
assert(!fish.imagine.visibility.past.length)
console.log('Training split, delayed updates, erasure, live steering, saves and migration passed')
