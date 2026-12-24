'use strict'

const assert=require('node:assert/strict')
const R=require('./turnover'),T=require('./tide-trial'),N=require('./anemones')
const Travel=require('./passage'),{create}=require('./personal-study.cjs')
const P=require('./pond'),A=require('./associations'),L=require('./ledges')
const w=create('shelter'),p=w.basins[0],c=p.cells.find(v=>!v.hunter)
const initial=JSON.stringify(w)
const g=T.group(p,c)
const read=(k=0)=>g.copies.map(q=>T.probe(q,k))
const decisions=k=>read(k).map(r=>r.visit)
const rose=read(),ice=read(2)
assert.deepEqual(decisions(0),[false,false,false])
assert.deepEqual(decisions(1),[true,true,true])
T.change(g)
assert.deepEqual(read(),rose)
T.present(g,0,true,true)
assert.deepEqual(read(),rose)
for(let i=0;i<2;i++)T.present(g,0,true)
assert.deepEqual(decisions(0),[false,false,false])
T.present(g,0,true)
assert.deepEqual(decisions(0),[false,false,true])
assert.deepEqual(read(2),ice)
assert.deepEqual(decisions(1),[true,true,true])
T.present(g,1,true)
assert.deepEqual(decisions(1),[true,true,false])
T.present(g,0,false)
assert.deepEqual(decisions(0),[false,true,true])
T.change(g)
T.present(g,0,false)
assert.deepEqual(decisions(0),[false,false,false])
assert.equal(JSON.stringify(w)===initial,true)
// How much contradictory evidence does legacy learning need?
const recovery=T.group(p,c)
T.change(recovery)
let n=0
while(!T.probe(recovery.copies[0],0).visit&&n<99){T.present(recovery,0,false);n++}
assert.equal(n,61)
const action=()=>({integration:{next:{asleep:false}},range:95})
const q=T.group(p,c).copies[2]
const [viewer,neighbor]=q.cells
const wall=L.layout('shelter')[0]
const viewerAt={...viewer,x:wall.x-36,y:wall.y,z:160},opposite={x:wall.x+36,y:wall.y,z:160}
assert(!R.sight({ledges:{walls:[wall]}},viewerAt,opposite,action()))
assert(R.sight({},viewerAt,opposite,action()))
assert(!R.sight({},viewerAt,opposite,{...action(),range:50}))
const blind=action()
blind.integration.next.asleep=true
assert(!R.sight({},viewerAt,opposite,blind))
// A neighbor's behavior is the only teaching signal available to a
// witness. Suppress or induce the cue independently of the actual touch.
function event(o={}){
 const v=structuredClone(q)
 const [a,b]=v.cells
 v.anemones.mode=o.shifted?'shifted':'witness'
 v.anemones.beds=[{x:110,y:70,z:52,kind:3,shut:v.t+120}]
 const frame=(first,second)=>R.finish(v,new Map([[a,first],[b,second]]),N)
 frame(o.first||action(),action())
 v.t++
 if(o.lost)v.cells.pop()
 v.frozen=!!o.frozen
 v.memory=!o.forget
 frame(o.last||action(),{...action(),withdraw:o.flinch})
 return a.anemone.context
}
assert(!event({first:blind}).changes)
assert(!event({last:blind}).changes)
assert(!event({lost:true}).changes)
assert(!event({frozen:true}).changes)
assert(!event({forget:true}).changes)
assert.equal(event({flinch:true}).changes.history[0].k,3)
assert.equal(event({flinch:true,shifted:true}).changes.history[0].k,0)
assert(event({flinch:true}).recent[3]>.4)
assert.equal(event({flinch:false}).recent[3],0)
assert(!viewer.anemone.context.recent)
assert(!neighbor.anemone.context.recent)
// Scheduled chemistry can cross a save boundary without issuing a
// lesson, training on a tide change or consuming the physics RNG.
N.enable(w,'witness')
R.cycle(w)
const before=p.anemones.sting.slice(),snapshot=JSON.stringify(c)
for(const b of w.basins){
 const state=b.state
 b.t=450;R.tick(b);assert.deepEqual(b.anemones.sting,before)
 b.t=451;R.tick(b)
 assert.equal(b.anemones.sting.filter(k=>before.includes(k)).length,1)
 assert.deepEqual(b.anemones.sting,p.anemones.sting)
 assert.equal(b.anemones.season.next,901)
 assert.equal(b.state,state)
 b.t=0
}
assert.equal(JSON.stringify(c),snapshot)
R.cycle(w,false)
assert(w.basins.every(b=>b.anemones.season.next===null))
R.cycle(w)
for(let t=0;t<50;t++){
 Travel.advance(w)
 if(w.basins.some(b=>b.anemones.tracks?.length))break
}
assert(w.basins.some(b=>b.anemones.tracks?.length))
const saved=JSON.stringify(w)
for(const b of w.basins)for(const f of b.cells)P.decide(b,f)
assert.equal(JSON.stringify(w)===saved,true)
const restored=JSON.parse(saved)
for(let i=0;i<15;i++){Travel.advance(w);Travel.advance(restored)}
assert.equal(JSON.stringify(w)===JSON.stringify(restored),true)
const offspring={}
N.hatch(offspring)
assert.deepEqual(offspring.anemone.context,A.hatch())
console.log('Tide, 61-touch baseline, reversal, retest, gaze, occlusion, missing reactions, false alarms, frozen learning and replay passed')
