'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),L=require('./language'),I=require('./integrated'),S=require('./social')
function make(mode){
 const p=P.pond('delta',true,'deep','column',true,true)
 P.setPredation(p,true)
 return S.enable(I.enable(L.enable(p)),mode)
}
function event(p,c,id,intake,hazard=false){
 const contact=S.observe(p,c,{id,kind:'sound',band:1},.5,1)
 const a={contact,intake:100,integration:{sky:{hazard}}}
 const n=p.social.completed
 S.finish(p,c,a)
 for(let i=1;i<=24;i++){
  assert.equal(p.social.completed,n)
  p.t++
  S.finish(p,c,{...a,contact:null,intake:i===1?intake:0})
 }
 assert.equal(p.social.completed,n+1)
}
{
 const p=make(),c=p.cells[0],s=c.temporal.mind.social
 event(p,c,2,32)
 assert.equal(S.last(s).reward,1)
 assert.equal(S.last(s).value,0)
 assert.equal(S.last(s).food,32)
 event(p,c,3,0,true)
 assert.equal(S.last(s).reward,-.8)
 assert.equal(S.last(s).known,false)
 event(p,c,2,32)
 assert.equal(p.social.repeat,1)
 assert(!("contacts" in s))
 const g=S.traits(c),good=S.predict(c,2,1,p.t,true),bad=S.predict(c,3,1,p.t,true)
 assert(good.value>0&&bad.value<0)
 assert(Math.abs(S.predict(c,2,1,p.t+g.half,true).anonymous-good.anonymous/2)<1e-9)
 assert(S.observe(p,c,{id:2,kind:'light',band:2},1,1).known)
 Object.assign(c,{x:100,y:50,z:30,a:0})
 // Use a receptive genotype. Random founders can clamp this band to zero.
 c.voice.read.fill(0);c.voice.gain.fill(0)
 for(let i=0;i<3;i++)c.voice.read[i*18+7]=.6
 const wave={kind:'sound',id:2,x:100,y:74,z:30,band:1,power:.5,t:p.t-1,duration:2}
 p.language.waves=[wave]
 const before=structuredClone(p),a=P.decide(p,c)
 assert.deepEqual(p,before)
 wave.id=3
 const b=P.decide(p,c)
 assert.deepEqual(a.language.raw,b.language.raw)
 assert(a.contact.value>b.contact.value)
 assert.notDeepEqual(a.inputs,b.inputs)
 assert.notDeepEqual(a.integration.state,b.integration.state)
 assert.notDeepEqual(a.deep.features,b.deep.features)
 assert(a.turn!==b.turn||a.thrust!==b.thrust)
 assert(!P.decide({...p,memory:false},c).contact)
 assert(!P.decide({...p,signals:false},c).contact)
 p.language.waves=[]
 assert(!P.decide({...p,probeScent:Array(6).fill(1)},c).contact)
 for(let id=4;id<=10;id++)event(p,c,id,0)
 assert.equal(s.w.voice.length,640)
 assert(S.predict(c,10,1,p.t,true).known)
 const pending={contact:a.contact,integration:a.integration}
 S.finish(p,c,pending)
 assert(s.pending)
 c.temporal.asleep=true
 S.finish(p,c,pending)
 assert.equal(s.pending,null)
}
{
 const p=make('anonymous'),c=p.cells[0]
 event(p,c,2,32)
 const a=S.predict(c,2,1,p.t,false),b=S.predict(c,3,1,p.t,false)
 assert.deepEqual(a,b)
 assert(a.value>0&&!a.known)
 assert(!c.temporal.mind.social.w.voice.some(Boolean))
 assert.equal(p.social.predictionError,p.social.anonymousError)
}
{
 const p=make(),c=p.cells[0]
 const n=p.cells.length
 c.due=1
 P.step(p)
 assert(Math.abs(p.social.energy-S.fee*n)<1e-10)
 const child=p.cells.find(o=>o.parent===c.id)
 assert(child.temporal.g.social.every((v,i)=>v>=0&&v<=1&&Math.abs(v-c.temporal.g.social[i])<=.18))
 assert.notDeepEqual(child.temporal.g.social,c.temporal.g.social)
 assert.equal(child.temporal.mind.social.completed,0)
 assert.equal(child.temporal.mind.social.pending,null)
 for(let i=0;i<150;i++)P.step(p)
 assert(p.social.repeat>0&&p.social.completed>p.social.repeat)
 const restored=JSON.parse(JSON.stringify(p))
 for(let i=0;i<30;i++){P.step(p);P.step(restored)}
 assert(JSON.stringify(restored)===JSON.stringify(p))
}
console.log('Social recognition, delayed feedback, combined pathways, inheritance and save replay passed')
