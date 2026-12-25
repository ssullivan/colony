'use strict'
const assert=require('node:assert/strict')
const G=require('./grazing'),M=G.memory,T=require('./grazing-trial'),R=require('./recall-trial')
const p=T.pool('practice'),c=p.cells[0],original=JSON.stringify(p)
const cruise=T.cruise(p,c).memory
const run=(mode,opts={})=>R.swim(p,c,cruise,mode,{side:-1,record:true,...opts})
const own=run('own'),opposite=run('own',{side:1}),swap=run('swap'),gone=run('own',{taken:true})
assert(own.correct&&own.bite&&own.error<3&&own.blind)
assert(!swap.correct&&swap.error>40)
assert.equal(own.seen,4)
assert(gone.rejected===8&&gone.bite===0&&gone.seen===null)
assert.deepEqual(own,run('own'))
for(let t=0;t<=own.release;t++){
 const a=own.frames[t],b=opposite.frames[t]
 for(const k of ['x','y','z','a','pitch','yaw','flow'])assert.deepEqual(a[k],b[k])
 assert.deepEqual(swap.frames[t].file,b.file)
 if(t<own.release)assert.equal(a.turn,b.turn)
 else assert.equal(a.turn,-b.turn)
}
for(let t=0;t<own.release+own.seen;t++){
 const a=own.frames[t],b=gone.frames[t]
 assert.deepEqual(a.file,b.file)
 assert.equal(a.turn,b.turn)
 assert.equal(a.thrust,b.thrust)
}
assert.equal(JSON.stringify(p),original)
const sight={range:40,bearing:0,down:0}
const m=M.initial(),flow=[0,0,0]
const look=()=>M.look(m,null,80)
const stroke=(d,yaw=0,learn=true)=>M.stroke(m,d,flow,yaw,0,0,learn)
stroke(M.look(m,sight,80),Math.PI)
assert(look().search&&look().file.miss===0)
const copy=JSON.stringify(m)
assert.deepEqual(M.look(JSON.parse(copy),null,80),look())
assert.equal(copy,JSON.stringify(m))
stroke(look(),-Math.PI)
assert.equal(M.look(m,sight,80).event,'return')
assert.equal(M.look(m,{...sight,bearing:1},80).event,'other')
stroke(M.look(m,sight,80))
assert(m.trust>.75)
const high=m.trust
stroke(look());stroke(look())
assert.equal(look().event,'empty')
assert.equal(M.look(m,null,30).file.miss,0)
p.film.mode='recall'
c.graze.recall=m
Object.assign(c,{gut:{nausea:0},temporal:{asleep:false},z:85})
c.body.hunger=.7
function action(fields={}){
 const a={meal:-1,turn:.2,range:80,targets:[],integration:{sky:{},next:{}},...fields}
 G.plan(p,c,a)
 return a
}
for(const alt of [{targets:[{dist:8}]},{route:{}},{polyp:{range:10}},{evade:true},{rest:true},{alarm:true},{withdraw:true},{surfacing:true}]){
 const a=action(alt)
 assert(!a.patch&&!a.grazing&&a.turn===.2)
}
assert.equal(action().patch.event,'empty')
stroke(look(),0,false)
assert.equal(m.trust,high)
assert.equal(m.file,null)
stroke(M.look(m,sight,80))
stroke(look());stroke(look());stroke(look())
assert(m.trust<high)
stroke(M.look(m,sight,80))
for(let i=0;i<41;i++)stroke(null)
assert.equal(m.file,null)
stroke(M.look(m,sight,80))
G.remember(p,c,{},true)
assert.equal(m.file,null)
G.remember({...p,memory:false},c,{},false)
assert.equal(c.graze.recall,undefined)
const baby=structuredClone(c)
baby.graze.recall=m
G.hatch(baby)
assert.equal(baby.graze.recall,undefined)
console.log('Single glimpse, identical escape, opposite memory, removal, trust, safety, expiry and newborn checks passed')
