'use strict'
const assert=require('node:assert/strict')
const V=require('./reliability'),L=require('./reliability-trial'),A=require('./anemones')
const stable=L.demo(false,'two',240),volatile=L.demo(true,'two',240)
assert.deepEqual(stable.by,volatile.by)
assert.equal(stable.choice,0)
assert.equal(volatile.choice,1)
assert(stable.turn<0&&volatile.turn>0)
for(const mode of ['fixed','erase']){
 assert.deepEqual(L.demo(false,'two',240,mode).risk,L.demo(true,'two',240,mode).risk)
}
assert.equal(L.demo(false,'both',240).choice,null)
assert.equal(L.demo(true,'both',240).choice,0)
assert.equal(L.demo(true,'two',240,'swap').choice,0)
const q=L.lane(),{c,p}=q
L.touch(q,0,true,10)
const m=c.anemone.context.reliability
assert.equal(V.estimate(m,1,80),.5)
assert.equal(V.estimate(m,0,10),.97)
const initial=structuredClone(m)
const expected=V.estimate(m,0,110)
L.touch(q,0,false,110)
assert.equal(m.loss,expected**2)
assert.equal(m.repeats,1)
assert(m.weights[2]>initial.weights[2])
assert.equal(L.choose(q,115).choice,0)
const saved=JSON.parse(JSON.stringify(q))
for(let i=1;i<=500;i++){
 for(const specimen of [q,saved])L.touch(specimen,i%4,i%7<3,115+30*i)
 assert(Math.abs(m.weights.reduce((a,b)=>a+b,0)-1)<1e-12)
 assert(m.weights.every(w=>w>0&&w<1))
}
assert.deepEqual(saved.c.anemone.context,c.anemone.context)
const child=structuredClone(c)
A.hatch(child)
assert.equal(child.anemone.context.reliability,undefined)
const snapshot=structuredClone(m)
p.frozen=true;L.touch(q,1,true,16000)
assert.deepEqual(m,snapshot)
p.frozen=false;p.reinforce=false;L.touch(q,1,true,16001)
assert.deepEqual(m,snapshot)
p.reinforce=true;p.memory=false;L.touch(q,1,false,16002)
assert.equal(c.anemone.context.reliability,undefined)
p.memory=true
L.touch(q,0,true,16003)
L.touch(q,1,false,16004)
assert.equal(L.choose(q,16005).choice,1)
const a=()=>({targets:[],meal:-1,range:120,integration:{sky:{},next:{}}})
const before=JSON.stringify(c)
for(const guard of [{evade:true},{rest:true},{alarm:true},{surfacing:true},{meal:0},
 {integration:{sky:{hazard:true},next:{}}},{integration:{sky:{},next:{asleep:true}}}]){
 const cmd={...a(),...guard}
 A.plan(p,c,cmd)
 assert(!cmd.polyp)
}
const cmd=a()
Object.defineProperty(p.anemones,'sting',{get(){throw Error('answer key read')}})
A.plan(p,c,cmd)
assert.equal(cmd.polyp.kind,1)
assert.equal(JSON.stringify(c),before)
console.log('Cross-color transfer, switch, frozen and erased memory, replay, birth, emergency and hidden-key checks passed')
