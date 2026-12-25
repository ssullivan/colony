'use strict'
const assert=require('node:assert/strict')
const M=require('./shell-memory'),N=require('./nests'),T=require('./shell-trial'),R=require('./sequence')
const eye=R.train().eye
const estimate=f=>Math.round(M.estimate(eye,f.state))
const alone=T.run(),missing=T.run(7,8,true)
for(let i=0;i<=72;i++){
 assert.deepEqual(alone[i].view,missing[i].view)
 assert.deepEqual(alone[i].state,missing[i].state)
}
assert.equal(estimate(missing[60]),7)
assert.equal(estimate(missing.at(-1)),6)
assert.equal(estimate(alone.at(-1)),7)
assert(missing.some(f=>f.empty))
for(let n=1;n<=8;n++){
 const rows=T.run(n)
 assert.equal(estimate(rows[60]),n)
 assert(rows.some(r=>r.returns))
 for(const r of rows)for(const o of r.state.slots)
  assert.deepEqual(Object.keys(o).sort(),['age','down','front','inside','miss','side','stone'])
}
assert.equal(T.run(10,4)[60].state.slots.length,4)
const origin={front:0,side:0,down:0}
const s=M.look(null,origin,[origin,{...origin,side:2}],[]).state
const second=M.look(s,origin,[origin],[false,false])
assert.equal(second.matches,1)
assert.equal(second.state.slots.length,2)
assert.deepEqual(second,M.look(s,origin,[origin],[false,false]))
assert(!M.same(s,{...origin,front:30}))
let state=s
for(let t=0;t<=M.life;t++)state=M.advance(state,0,{forward:0,side:0,down:0})
assert(!state)
// A builder can aim at a remembered piece. No physical handle survives.
const c={x:220,y:180,z:62,a:0,id:1,age:220,e:50,g:[0],body:{hunger:0,breath:0,vx:0,vy:0},vz:0,yawRate:0}
const p={cells:[c],memory:true,t:43,forest:{beds:[{x:220,y:180,top:44}]}}
N.enable({basins:[p]},'tracks',true)
const site=p.nests.sites[0]
p.nests.objects.length=1
const plan=()=>{
 const a={meal:-1,range:90}
 N.plan(p,c,a)
 return a
}
const before=JSON.stringify(p),first=plan()
assert.equal(JSON.stringify(p),before)
assert.equal(first.builder.tracks.state.slots.length,1)
N.commit(p,c,first);N.follow(p,c)
p.t=88
const hidden=plan()
assert(hidden.builder.focus?.age&&!hidden.grip)
p.nests.objects.length=0
assert.deepEqual(plan(),hidden)
p.memory=false
assert(!plan().builder.focus)
p.memory=true
N.leave(p,c);assert(!c.nest.shelf)
assert(!N.mind().shelf)
// With two hidden deposits, the third grip changes the learned brace action.
function deliver(recall){
 const w=structuredClone(p),fish=w.cells[0],m=fish.nest
 w.nests.sites[0].need=4
 const object={...N.lip(w,fish),held:fish.id,settled:false}
 w.nests.objects=[object];m.load=0
 m.shelf=M.look(null,origin,[-6,6].map(side=>({...origin,inside:true,side})),[]).state
 if(!recall)m.shelf.slots=[]
 for(const o of m.shelf.slots)o.age=3
 N.release(w,fish)
 return m.credit.last
}
assert(!deliver(false).press&&deliver(true).press)
console.log('Tracking, theft, hidden steering, contact gates, release and learned brace passed')
