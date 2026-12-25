'use strict'
const assert=require('node:assert/strict')
const G=require('./grazing'),T=require('./grazing-trial'),C=G.closing
const view=range=>({range,bearing:0,down:0})
const skin=Math.tanh(1/3)
function read(speed){
 let m=null
 for(let t=0;t<=20;t++){
  const q=view(4*Math.round((56-t*speed)/4))
  const old=JSON.stringify(m)
  const next=C.track(m,q,skin)
  assert.equal(JSON.stringify(m),old)
  assert.deepEqual(next,C.track(JSON.parse(old),q,skin))
  if(t<8)assert.equal(next.drift,0)
  m=next
 }
 return m
}
const head=read(.5),tail=read(1.5)
assert(head.drift<-.36&&tail.drift>.36)
assert.equal(tail.history.length,C.span+1)
assert(C.command(.3,tail.drift)<.3&&C.command(.3,head.drift)>.3)
assert.equal(C.command(.3,.05),.3)
assert.equal(C.track(tail,null,skin),null)
assert.equal(C.track(tail,{...view(12),bearing:1},skin),null)
assert.equal(C.track(tail,{...view(12),down:8},skin),null)
assert.equal(C.track(tail,view(56),skin).history.length,1)
const p=T.pool('practice'),c=p.cells[0],cruise=T.cruise(p,c).memory
const original=JSON.stringify(p)
function swim(surge,mode='closing',config={}){
 return T.swim(p,c,G.prior,mode,{cruise,surge,z:88,radius:72,record:true,...config})
}
for(const surge of [-.55,.55]){
 const r=swim(surge),control=swim(surge,'practice')
 assert.equal(r.bite,1)
 assert.equal(control.bite,0)
 assert.equal(swim(surge,'closing',{invert:true}).bite,0)
 const first=r.frames.findIndex(f=>f.cue.view.range<=28)
 assert(first>=8)
 for(let i=0;i<first;i++)assert.deepEqual(r.frames[i].command,control.frames[i].command)
 const q=r.frames[first].cue
 assert(Math.sign(q.base-q.drive)===Math.sign(surge))
 const bent=swim(surge,'closing',{deflect:true})
 assert.equal(bent.bite,1)
 assert(Math.abs(bent.frames.at(-1).flow.x)<Math.abs(surge))
 const disabled=T.swim({...p,memory:false},c,G.prior,'closing',{cruise,surge,z:88,radius:72,record:true})
 assert(disabled.frames.every(f=>!f.cue.count&&f.cue.drive===.24))
 assert.equal(r.gain,G.prior)
}
assert.equal(JSON.stringify(p),original)
const a={thrust:.2,rest:true}
c.graze.track=tail
p.film.mode='closing'
G.commit(p,c,a,{},false)
assert.equal(c.graze.track,null)
console.log('Paired approaches, working memory, track resets, sight gates, pressure, flow and independent replay passed')
