'use strict'
const assert=require('node:assert/strict')
const G=require('./grazing-trial'),T=require('./wayfinding-trial'),W=require('./wayfinding'),I=require('./imagination')
const pool=G.pool('compass'),original=JSON.stringify(pool)
const run=(mode,options)=>T.swim(pool,pool.cells[0],mode,{record:true,...options})
const a=run('plan'),b=run('direct'),short=run('short'),mirror=run('mirror')
assert(a.arrived&&!a.bumps&&a.changes>0)
assert(!b.arrived&&b.bumps>0&&!b.changes)
assert.equal(mirror.first,-a.first)
assert.equal(a.first,-run('plan',{side:-1}).first)
assert.equal(a.frames[0].q.selected.path.length,40)
assert.equal(short.frames[0].q.selected.path.length,8)
for(const f of a.frames)if(f.q)for(const row of f.q.options){
 assert(Number.isFinite(row.front+row.side+row.cost+row.clear))
 if(f.q.blocked)assert(Number.isFinite(row.feel))
}
const open=run('plan',{clear:true})
assert(open.arrived&&!open.detours)
assert.deepEqual(open.frames.map(f=>f.x),run('direct',{clear:true}).frames.map(f=>f.x))
assert.deepEqual(a,run('plan'))
assert.equal(original,JSON.stringify(pool))
// Test the actual Imagination entry point. Motion and place inputs are
// identical in the twins. Only their learned cost of effort differs.
const c=structuredClone(pool.cells[0])
Object.assign(c,{x:270,y:350,z:76,a:0,gut:{nausea:0,full:0},experience:{motion:{...T.practice(pool,c),u:0,v:0}}})
const p={...pool,forecast:true,routes:true,reinforce:true,navigation:{},imagination:{mode:'full',seed:0},
 ledges:{...pool.ledges,relief:{forms:[[340,362,180,23,31,174]]}}}
W.enable({basins:[p]},'plan');I.hatch(p,c)
const stroke={route:{kind:'meal',front:140,side:0,vertical:0},meal:-1,thrust:.31,turn:.2,dive:0,
 range:80,inputs:[0,0,0],integration:{sky:{hazard:false},next:{}}}
function plan(overrides={}){
 const act={...stroke,...overrides}
 I.plan(p,c,act,true)
 return act
}
const before=JSON.stringify([p,c])
const q=plan().journey
assert(q.changed&&q.blocked&&!q.reranked)
for(const v of [{route:null},{rest:true},{evade:true},{surfacing:true},{meal:0},{alarm:true},
 {integration:{sky:{hazard:true},next:{}}},{integration:{sky:{hazard:false},next:{asleep:true}}}]){
 assert(!plan(v).journey)
}
assert.equal(JSON.stringify([p,c]),before)
for(const key of ['routes','memory','forecast','reinforce']){
 p[key]=false;assert(!plan().journey);p[key]=true
}
p.imagination.travel.mode='watch'
assert.equal(plan().turn,stroke.turn)
p.imagination.travel.mode='plan'
for(let h=0;h<3;h++)for(let i=0;i<5;i++)c.imagine.weights[(h*5+i)*12+9]=1
const twin=plan()
assert(twin.journey.reranked&&twin.thrust<q.thrust)
W.finish(p,c,twin)
assert.equal(p.imagination.travel.reranked,1)
c.body.breath=.5
assert(!plan().journey)
console.log('Matched detours, sensor reversal, clear water, urgency, forecast costs and pure inspection passed')
