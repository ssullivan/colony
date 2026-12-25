'use strict'
const assert=require('node:assert/strict')
const T=require('./synapse-trial'),S=require('./social'),D=require('./dreaming')
const G=require('./digestion'),M=require('./tasting'),W=require('./waters')
const I=require('./integrated')
const save=o=>JSON.parse(JSON.stringify(o))
const measures={dream:['dream','replays'],social:['turn','value'],taste:['score','spit']}
for(let seed=84;seed<108;seed++){
 const {fish,twin,blank,run}=T.experiment(seed)
 const saved=save(fish),own=run(),copy=run('twin'),erased=run('erase')
 assert(own.dream<erased.dream&&erased.dream<copy.dream)
 assert(own.turn<0&&copy.turn>0&&!erased.turn)
 assert(own.spit&&!copy.spit&&!erased.spit)
 assert.deepEqual(own,T.probe(saved))
 assert.deepEqual(own,T.probe(fish))
 assert(!M.view(saved.mouth).log.length&&!G.history(saved.palate).length)
 assert(!saved.palate.traces.length&&!saved.gut.packets.length&&!saved.temporal.mind.social.pending)
 for(const [area,keys] of Object.entries(measures)){
  for(const [mode,donor] of [['erase',erased],['twin',copy]]){
   const expected={...own}
   for(const key of keys)expected[key]=donor[key]
   assert.deepEqual(run(mode,area),expected)
  }
 }
 // One voice can reverse the response with the entire channel held fixed.
 const receiver=save(fish)
 receiver.temporal.mind.social.w.voice=twin.temporal.mind.social.w.voice.slice()
 const reply=S.predict(receiver,2,1,24,true)
 assert(reply.value>0&&reply.anonymous<0)
 assert.equal(S.predict(receiver,2,1,24,false).value,reply.anonymous)
 // Generalization across nearby water, with no example log.
 assert(W.decide(fish.mouth.coating,.29,'local',0,.1,0).spit)
 assert(!W.decide(fish.mouth.coating,.85,'local',0,.1,0).spit)
 assert.deepEqual(save(fish),saved)
 assert.deepEqual(T.probe(blank),erased)
 const {p,c}=T.bench(seed)
 c.id=3
 I.hatch(p,c,fish);S.hatch(p,c,fish);G.hatch(p,c,fish);M.hatch(p,c)
 assert.deepEqual(T.probe(c),erased)
 assert.notEqual(c.mouth.coating.value,fish.mouth.coating.value)
 assert.notEqual(c.temporal.mind.social.w.voice,fish.temporal.mind.social.w.voice)
 assert.notEqual(c.temporal.mind.dream.input,fish.temporal.mind.dream.input)
}
console.log('24 matched newborns passed selective erasure, transfer, voice isolation, inheritance and reload')
// A first-order transition model should preserve alternation. Cut just
// the links and a generated trajectory should lose its order.
const m={}
D.reset(m)
for(let i=0;i<60;i++){
 const x=Array(12).fill(0);x[0]=1;x[8]=i%2
 D.encode(m,x,i%2)
}
assert.equal(m.dream.input.length,2)
const alternates=seq=>seq.every((r,i)=>!i||r.label!==seq[i-1].label)
assert(alternates(D.generate(m.dream,{seed:84})))
for(const row of m.dream.link)row.fill(0)
assert(!alternates(D.generate(m.dream,{seed:84})))
for(let i=0;i<400;i++)D.encode(m,[1,...Array.from({length:11},(_,k)=>Math.sin((k+1)*i))],i%2)
assert.equal(m.dream.input.length,D.units)
assert(D.generate(m.dream,{seed:42}).every(r=>r.x.every(Number.isFinite)))
console.log('Dream order depends on recurrent weights and storage remains bounded')
