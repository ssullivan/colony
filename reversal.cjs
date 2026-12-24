'use strict'
const assert=require('node:assert/strict')
const {pond,step}=require('./pond')
const rules=require('./adaptation')
const lab=require('./reversal')
const worlds=require('./ecosystems')
const diet=require('./changing')
const old={}
rules.learn(old,2,-6,20)
assert.equal(rules.recall(old,2,20),-1.75)
assert.equal(rules.recall(old,2,140),-.875)
assert.equal(rules.recall(old,2,260),0)
const c={rule:{rate:.5,span:100,reset:1}}
rules.learn(c,1,38,1)
assert.equal(c.tastes[1].value,30)
rules.learn(c,2,-6,1)
assert(c.tastes[1].value<30&&c.tastes[1].value>22)
assert.equal(c.tastes[2].value,8)
assert.equal(rules.recall(c,1,101),0)
const scene={regime:'diet',weather:{diet:true,values:[22,38,-6]},reinforce:false,t:1}
const before=JSON.stringify(c)
assert.equal(diet.eat(scene,c,{kind:2}),-6)
assert.equal(JSON.stringify(c),before)
assert.deepEqual(rules.inherit({adapt:false},c),c.rule)
const pool=worlds.create('adapt','changing',1,0,true,true)
for(let i=0;i<54;i+=2)assert.deepEqual(pool.cells[i].rule,pool.cells[i+1].rule)
const p=pond('delta',true,'mixed','changing',true,true)
for(let i=0;i<500;i++)step(p)
const children=p.cells.filter(c=>c.gen>0)
assert(children.some(c=>JSON.stringify(c.rule)!==JSON.stringify(p.origins[c.root].rule)))
const snapshot=JSON.stringify(p)
for(const child of [children.find(c=>c.deep),children.find(c=>!c.deep)]){
 const origin=p.origins[child.root]
 for(const period of [4,8,12]){
  const tests=lab.compare(child,origin,{period})
  for(const result of tests){
   assert.equal(result.rounds.length,24)
   assert.equal(result.recovery.length,24/period-1)
   assert.equal(result.after,result.rounds.slice(period).filter(v=>v.gain===38).length)
   assert(result.rounds.every((r,i)=>r.good===1+Math.floor(i/period)%2))
   assert.deepEqual(result.rounds.map(r=>r.food),tests[0].rounds.map(r=>r.food))
  }
  assert(tests[3].rounds.every(r=>r.prior.every(x=>x===0)))
  assert(tests[0].rounds.some(r=>r.prior.some(x=>x!==0)))
  assert.deepEqual(lab.run(child,{period,trace:true}),tests[0])
  const mirrored=lab.run(child,{period,trace:true,mirror:true})
  assert(mirrored.rounds.every((r,i)=>r.food[0].kind!==tests[0].rounds[i].food[0].kind))
 }
}
assert.equal(JSON.stringify(p),snapshot)
const restored=JSON.parse(snapshot)
for(let i=0;i<150;i++){step(p);step(restored)}
assert(JSON.stringify(p)===JSON.stringify(restored))
assert.deepEqual(lab.recoveries([0,0,0,0,0,1,1,0,1,0,1,0].map(gain=>({gain})),4),[3,null])
console.log('Taste rules, inheritance, paired trials, isolation, recovery and reload passed')
