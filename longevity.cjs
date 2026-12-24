'use strict'
const assert=require('node:assert/strict')
const {setup,seeds}=require('./longevity-study.cjs'),L=require('./longevity')
const P=require('./pond'),T=require('./passage'),I=require('./integrated')
const Nursery=require('./nursery')
const long=setup('fry-check','long'),original=setup('fry-check','standard')
assert.deepEqual(seeds,L.seeds)
const strip=w=>JSON.stringify(w,(k,v)=>k==='nursery'?undefined:v)
assert(strip(long)===strip(original),'the intervention changed the starting animals or food')
assert(long.basins.every(b=>b.nursery.guard===180&&b.cells.length===36))
assert.throws(()=>Nursery.seed(long,'standard'))
function pair(w){
 const p=w.basins[0]
 const hunter=p.cells.find(c=>c.hunter),grazer=p.cells.find(c=>!c.hunter)
 const copy=structuredClone({...p,cells:[hunter,grazer],food:[],supply:0})
 const [h,g]=copy.cells
 Object.assign(h,{x:92,y:110,z:30,a:0})
 Object.assign(g,{x:101,y:110,z:30,a:Math.PI})
 return {p:copy,h,g}
}
for(const [w,age] of [[long,180],[original,35]]){
 const {p,h,g}=pair(w)
 g.age=age-1
 assert(!P.decide(p,h).victim)
 g.age=age
 assert.equal(P.decide(p,h).victim,g)
 g.age=179;g.x=h.x=710;h.y=g.y=500
 assert(!P.decide(p,h).victim,'nursery lagoon guard changed')
 g.age=180
 assert.equal(P.decide(p,h).victim,g)
 g.x=h.x=236;g.y=h.y=216;g.z=h.z=150
 assert(!P.decide(p,h).victim,'lost cave shelter')
}
// Compare the two actual energy debits on the same stroke. No digestion,
// births or prey contacts. Other costs are present on both sides.
for(const hunter of [false,true]){
 const readings=[]
 const real=I.commit
 try{
  for(const w of [original,long]){
   const {p,g,h}=pair(w),c=hunter?h:g
   p.cells=[c]
   c.e=70
   let charge
   I.commit=(p,c,a)=>{
    const sleep=real(p,c,a)
    const [motor,sense,agility]=c.g
    const rate=(hunter?(a.rest?.17:.32):.45)*(sleep?.3:1)
    charge=rate*(.09+.18*motor**2*(.35+.65*a.thrust**2)+.13*sense**2+.075*agility**2)
    return sleep
   }
   P.step(p);readings.push({charge,e:c.e})
  }
 }finally{I.commit=real}
 const [a,b]=readings
 assert.equal(a.charge,b.charge)
 assert(Math.abs((b.e-a.e)-.4*a.charge)<1e-9)
}
for(const [w,hunter,ripe,need,gap] of [[long,false,400,170,500],[long,true,180,118,0],[original,false,180,118,0]]){
 const {p,g,h}=pair(w),c=hunter?h:g
 p.cells=[c]
 c.age=ripe-2;c.e=need+5
 P.step(p);assert(!c.due)
 c.e=need-1
 P.step(p);assert(!c.due)
 c.e=need+5
 P.step(p)
 assert.equal(c.due,p.t+75)
 assert(c.e>need-59&&c.e<need-58)
 // Move a pregnancy into another basin and round-trip the saved state.
 const dst={...w.basins[1],cells:[c],supply:0,food:[],t:c.due-1}
 const saved=JSON.parse(JSON.stringify(dst))
 P.step(saved)
 const [parent,kid]=saved.cells
 assert.equal(kid.parent,c.id)
 assert.equal(kid.age,0)
 assert.equal(kid.e,55)
 assert(!parent.due)
 if(gap){
  assert.equal(parent.nextBrood,saved.t+gap)
  saved.t=parent.nextBrood-2;parent.age+=gap-2;parent.e=210
  P.step(saved);assert(!parent.due)
 }else assert.equal(parent.nextBrood,undefined)
 parent.e=200;P.step(saved)
 assert.equal(parent.due,saved.t+75)
}
// An older save need not have any new properties.
const old=pair(original),legacy=structuredClone(old.p)
delete legacy.nursery
P.step(legacy);P.step(old.p)
assert(strip(legacy)===strip(old.p))
const replay=JSON.parse(JSON.stringify(long))
for(let i=0;i<5;i++){T.advance(long);T.advance(replay)}
assert(JSON.stringify(long)===JSON.stringify(replay))
// Live monitoring takes a census after all three basins exchange fish.
// The two versions must follow identical paths, even across the gate.
const monitored=setup('demography','long'),blind=structuredClone(monitored)
L.begin(monitored)
assert.equal(monitored.lifetimes.n,93)
const discard=(k,v)=>k==='lifetimes'?undefined:v
for(const w of [monitored,blind]){
 const [a]=w.basins
 for(const b of w.basins)b.t=124
 const g=a.cells.find(c=>!c.hunter)
 Object.assign(g,{age:399,due:126,x:a.basin.x,y:a.basin.y,z:a.basin.z})
 T.advance(w)
 assert(w.basins[1].cells.includes(g))
 T.advance(w)
 const child=w.basins[1].cells.find(c=>c.parent===g.id)
 assert(child)
 child.age=179
 T.advance(w)
}
assert(JSON.stringify(monitored,discard)===JSON.stringify(blind))
assert.equal(monitored.lifetimes.alive,93)
assert.equal(monitored.lifetimes.adultYoung,1)
for(const basin of monitored.basins)basin.cells=basin.cells.filter(c=>c.hunter)
T.advance(monitored)
assert.equal(monitored.lifetimes.alive,0)
assert.equal(monitored.lifetimes.median,128)
assert.equal(monitored.lifetimes.adultYoung,1)
T.advance(monitored)
assert.equal(monitored.lifetimes.median,128)
L.begin(blind)
assert(!blind.lifetimes)
// Boundary checks use constructed rows. No invented rows enter the study.
const demo=seeds.flatMap((seed,j)=>['standard','long'].map(mode=>({
 seed,mode,end:3000,pop:Array.from({length:10},(_,i)=>[mode==='long'&&i>=3?120:100,
   mode==='long'&&i===9&&j<2?0:3]),starved:47,hunted:0,births:0,peakGen:0,adultYoung:0,
 fish:Array.from({length:93},(_,id)=>({id,death:id<47?(mode==='long'?1499:1000):null,meals:0,adultYoung:0}))
})))
const exact=L.assess(demo)
assert.equal(exact.long.median,1500)
assert.equal(exact.long.exact,1499)
assert.equal(exact.hunters,22)
assert(exact.passed)
assert.equal(L.alive(demo[1],1499),46)
const censored=structuredClone(demo[1])
censored.fish[0].death=null
assert.equal(L.summarize(censored).censored,1)
assert.equal(L.summarize(censored).median,3000)
assert.throws(()=>L.assess(demo.slice(1)))
demo[5].pop.at(-1)[1]=0
assert.deepEqual(L.assess(demo).gates,[true,true,false])
demo[1].pop[3][0]++
demo[1].fish[46].death=1480
for(const f of demo[1].fish.slice(0,46))f.death=1480
assert.deepEqual(L.assess(demo).gates,[false,false,false])
console.log('Matched founders, both energy charges, capture boundaries, conception, delivery, spacing, saves, censoring and gate limits passed')
