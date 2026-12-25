'use strict'
const assert=require('node:assert/strict'),S=require('./shoal'),P=require('./passage'),F=require('./food-web')
const Pond=require('./pond'),{setup}=require('./longevity-study.cjs'),{census}=require('./copepods.cjs')
const stats=mode=>({mode,lessons:0,positives:0,error:0,reference:0})
{
 const a=S.brain(91),b=S.brain(91),u=stats('learn'),v=stats('mute')
 for(let t=0;t<12;t++)S.predict(a,u,[0,.4,.6,0])
 assert.equal(a.lessons,0)
 S.predict(a,u,[1,0,0,0])
 assert.equal(a.positives,1)
 assert.equal(a.lessons,1)
 assert.equal(a.caution,0)
 for(let t=0;t<13;t++)S.predict(b,v,[0,.4,.6,0])
 assert.equal(b.positives,0)
 assert.notDeepEqual(a.w,b.w)
 const child=S.brain(89,a)
 assert.notDeepEqual(child.genes,a.genes)
 assert.equal(child.lessons,0)
 assert.equal(child.queue.length,0)
 assert(child.w.every(x=>x===0))
 for(let j=0;j<child.genes.length;j++)assert(Math.abs(child.genes[j]-a.genes[j])<=.06001)
}
{
 const a=S.brain(44),b=S.brain(44),u=stats('learn'),v=stats('mute')
 let held=0
 for(let t=0;t<600;t++){
  const x=[+(t%19===0),.9,.1,0]
  held+=+(S.predict(a,u,x)>0)
  assert.equal(S.predict(b,v,x),0)
  assert.equal(a.risk,b.risk)
  assert(a.risk>=0&&a.risk<=1)
 }
 assert(held>0)
 assert.deepEqual(a.w,b.w)
 assert.equal(u.error,v.error)
}
const world=()=>F.enable(setup('shoal','long'),{shoal:'learn'})
const w=world()
const check=p=>assert(Math.abs(F.audit(p).error)<.00001)
for(const p of w.basins){
 check(p)
 assert.equal(p.web.shoal.fish.length,6)
 const [a,b]=p.web.shoal.fish
 assert.notDeepEqual(a.mind.genes,b.mind.genes)
 assert.notEqual(a.mind.x,b.mind.x)
}
{
 // One physical target, two mouths. A juvenile cannot catch it,
 // a newborn silver is fair prey for an adult and the loser gets no packet.
 const p=structuredClone(w.basins[0]),s=p.web.shoal
 const [h,k]=p.cells.filter(c=>c.hunter),f=s.fish[0]
 p.cells=[h,k];s.fish=[f];p.food=[];p.supply=0
 for(const c of [h,k,f])Object.assign(c,{age:180,x:92,y:110,z:30,a:0})
 h.age=179;assert.equal(Pond.decide(p,h).victim,null)
 h.age=180;f.age=179;assert.equal(Pond.decide(p,h).victim,f)
 f.age=0;assert.equal(Pond.decide(p,h).victim,f)
 p.web.opening=F.audit(p).stock
 Pond.step(p);check(p)
 assert.equal(s.eaten,1)
 assert.equal(s.fish.length,0)
 assert.equal(p.hunts,1)
 assert.equal(h.gut.packets.length+k.gut.packets.length,1)
 const q=h.gut.packets[0]||k.gut.packets[0]
 assert(q.value===q.organic&&q.value<=38&&q.steps===0)
 assert.equal(S.take(p,f,F),0)
 check(p)
}
{
 const p=structuredClone(w.basins[0]),s=p.web.shoal
 const [f,g]=s.fish
 s.fish=[f,g]
 f.e=85;f.age=179;f.rest=10
 g.age=1599;g.rest=10
 p.web.opening=F.audit(p).stock
 S.step(p,F);check(p)
 assert.equal(s.deaths,1);assert.equal(s.births,1)
 assert.equal(s.fish[1].age,0);assert.equal(s.fish[1].mind.lessons,0)
}
for(let t=0;t<110;t++){
 P.advance(w)
 for(const p of w.basins){check(p);census(p)}
}
const next=JSON.parse(JSON.stringify(w))
for(let i=0;i<15;i++){P.advance(w);P.advance(next)}
assert.equal(JSON.stringify(w)===JSON.stringify(next),true)
assert(w.basins.every(p=>p.web.shoal.lessons>0))
console.log('Six cells, delayed teaching, muted predictions, inheritance, reach, newborn prey, single capture, ledger and replay passed')
{
 // Verify the 12-tick horizon and charge each outcome to the gap at
 // decision time, even if another hunter is visible when it matures.
 const m=S.brain(101),s=stats('elapsed'),hist=[]
 for(let t=0;t<120;t++){
  const seen=[12,25,27,110].includes(t)
  S.predict(m,s,[+seen,0,0,0])
  hist.push({seen,gap:m.gap,estimate:m.elapsed})
  if(t===12)assert.equal(m.windows[4].hits,1)
  if(t===25)assert.equal(m.windows[0].hits,1)
 }
 const expected=Array.from({length:5},()=>({n:0,hits:0}))
 let loss=0
 for(let t=0;t<hist.length-12;t++)if(!hist[t].seen){
  const x=hist[t],y=+hist.slice(t+1,t+13).some(e=>e.seen)
  const b=expected[S.gapIndex(x.gap)]
  b.n++;b.hits+=y;loss+=(x.estimate-y)**2
 }
 assert.deepEqual(m.windows,expected)
 assert.equal(s.scores.elapsed,loss)
 for(const [gap,k] of [[null,4],[1,0],[3,0],[4,1],[12,1],[13,2],[48,2],[49,3]])assert.equal(S.gapIndex(gap),k)
 for(const mode of S.modes){
  const a=S.brain(10),u=stats(mode)
  for(let t=0;t<300;t++){
   const danger=+(t%20===0)
   const caution=S.predict(a,u,[danger,.5,.1,0])
   const r=({learn:a.risk,rate:a.rate,pooled:a.pooled,elapsed:a.elapsed,mute:0})[mode]
   assert.equal(caution,danger?0:Math.max(0,Math.min(1,(r-.1)*3)))
  }
 }
 // A previous save has pending neural predictions and no elapsed history.
 const v=stats('learn'),old=S.brain(2)
 old.queue=Array.from({length:12},()=>({x:old.x,risk:.3,rate:.05}))
 for(let t=0;t<13;t++)S.predict(old,v,[0,0,0,0])
 assert.equal(v.lessons,13);assert.equal(v.scores.n,1)
 console.log('Return times, forecast alignment, old saves and equal caution rules passed')
}
