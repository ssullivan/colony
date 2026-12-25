'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),C=require('./column'),L=require('./language'),I=require('./integrated')
const make=(mode='hybrid')=>{
 const p=P.pond('delta',true,'deep','column',true,true)
 P.setPredation(p,true)
 return I.enable(L.enable(p),mode)
}
{
 const p=make(),c=p.cells[0]
 Object.assign(c,{x:100,y:50,z:30,a:0})
 const call={kind:'sound',id:2,x:180,y:50,z:30,band:1,power:.8,t:100,duration:2}
 assert.equal(L.strength(c,call,102),0)
 assert(L.strength(c,call,103)>0&&L.strength(c,call,104)>0)
 assert.equal(L.strength(c,call,105),0)
 assert.equal(L.strength(c,{...call,id:c.id},103),0)
 assert.equal(L.strength(c,{...call,x:500},112),0)
 assert(L.strength({...c,x:953},{...call,x:2},101)>0)
 const light={...call,kind:'light',x:560,y:305,z:150}
 const target={...c,x:420,y:305,z:150}
 assert.equal(L.strength(target,light,101),0)
 assert(L.strength({...target,z:20},{...light,z:20},101)>0)
 assert.equal(L.strength({...target,z:20},{...light,z:20},100),0)
 p.language.waves=[call];p.t=103
 const before=structuredClone(p),heard=P.decide(p,c)
 assert(heard.language.raw[7]>0)
 assert.deepEqual(p,before)
 const silent=P.decide({...p,language:{...p.language,deaf:true}},c)
 assert(silent.language.raw.every(v=>!v))
 assert.notDeepEqual(heard.inputs,silent.inputs)
 assert.equal(heard.language.fee>=.0038,true)
 p.signals=false
 const off=P.decide(p,c)
 assert(off.emit.every(v=>!v)&&!off.language.light&&!off.language.sound&&!off.language.fee)
}
{
 const p=make(),c=p.cells[0]
 Object.assign(c,{x:40,y:55,z:25})
 C.emit(p,c,[1,1,1,1,1,1],1)
 assert.deepEqual(P.decide(p,c).language.raw.slice(0,6),Array(6).fill(1))
 C.mix(p)
 const left=P.decide(p,c).language.raw.slice(0,6)
 assert.equal(new Set(left).size,6)
 assert(left[3]>left[2])
 assert(p.field.every(v=>v>=0&&v<=1))
 c.voice.next=[0,0]
 c.voice.send.fill(0)
 for(let j=0;j<11;j++)c.voice.send[9*j+8]=.7
 const a=P.decide(p,c)
 assert(a.language.sound&&a.language.light&&a.emit.length===6)
 const batch=[]
 L.begin(p);L.commit(p,c,a,batch)
 assert.equal(p.language.waves.length,0)
 L.finish(p,batch)
 assert.equal(p.language.waves.length,2)
 assert.equal(P.decide(p,c).language.sound,null)
 assert.equal(P.decide(p,c).language.light,null)
 assert(p.language.energy>0)
}
{
 const p=make()
 for(let t=0;t<380;t++)P.step(p)
 const restored=JSON.parse(JSON.stringify(p))
 for(let t=0;t<30;t++){P.step(p);P.step(restored)}
 assert.equal(JSON.stringify(p)===JSON.stringify(restored),true)
 assert(p.integrated.dreams&&p.integrated.sleep&&p.integrated.samples)
 assert.equal(p.language.history.length,120)
 assert(p.language.recent.length<=32&&p.language.received.every(v=>v>0))
 assert(p.cells.every(c=>c.temporal.memory.length===48&&c.deep&&c.temporal.mind.cal&&c.temporal.mind.reason))
 const c=p.cells[0],copy=structuredClone(c)
 copy.id=2000
 L.hatch(p,copy,c);I.hatch(p,copy,c)
 assert.notDeepEqual(copy.voice.gain,c.voice.gain)
 assert.equal(copy.temporal.mind.n,0)
 assert.equal(copy.temporal.mind.reason.seen,0)
 assert.equal(copy.temporal.mind.dream.input.length,0)
 assert.equal(copy.temporal.g.type,c.temporal.g.type)
 const r=make('competition')
 assert.equal(new Set(r.cells.map(o=>o.temporal.g.type)).size,6)
 const legacy=P.pond('old',true,'mixed','column',true,true)
 const old=structuredClone(legacy)
 L.enable(legacy)
 assert.deepEqual(legacy.field.slice(0,3*C.N),old.field)
 assert.deepEqual(legacy.cells.map(o=>o.brain),old.cells.map(o=>o.brain))
 assert.equal(legacy.state,old.state)
}
console.log('Pulse propagation, light occlusion, reception, silence, six scent fields, costs, timing, combined learning, inheritance, migration and replay passed')
{
 const rows=require('./language-results.json')
 assert.equal(rows.length,36)
 const seeds=new Set(rows.map(r=>r.seed))
 assert.equal(seeds.size,6)
 for(const seed of seeds){
  const group=rows.filter(r=>r.seed===seed)
  assert.equal(new Set(group.map(r=>r.condition)).size,6)
  assert(group.every(r=>r.ticks===6000||r.alive===0))
  for(const r of group){
   assert(r.day24.livingTicks<=r.livingTicks&&r.day24.births<=r.births)
   if(r.condition==='silent'||r.condition==='deaf'){
    assert(r.heard.every(v=>!v))
    assert(r.signalCost>0)
   }
   if(r.condition==='combined'){
    assert(r.probes.every(q=>q.exposed>=q.changed&&q.changed>0))
    assert(r.samples>0&&r.dreams>0&&r.accepted<=r.trials)
   }
  }
 }
}
