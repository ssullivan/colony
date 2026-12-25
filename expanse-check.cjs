'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),T=require('./passage'),F=require('./food-web'),N=require('./nursery')
function start(mode='long',hunters=true,seed='beyond',living=false,nest='tempo'){
 const a=P.pond(seed,true,'deep','column',true,true,null,22)
 if(hunters)P.setPredation(a,true)
 for(const name of ['language','integrated','social','sea','body','expectations','places'])require('./'+name).enable(a)
 const w=T.extend(T.expand(T.connect(a,true,22),22))
 require('./reach.cjs').install(w,living)
 N.seed(w,mode)
 require('./pleasure').enable(w)
 require('./hydro').enable(w,true,living)
 require('./nests').enable(w,nest,true)
 F.enable(w,{nursery:true,pods:true})
 require('./pain').enable(w,'local')
 return w
}
function check(w){
 const cells=w.basins.flatMap(p=>p.cells)
 assert.equal(cells.length,new Set(cells.map(c=>c.id)).size)
 for(const p of w.basins){
  assert(Math.abs(F.audit(p).error)<1e-5)
  assert.equal(p.t,w.basins[0].t)
  for(const c of p.cells)assert(Number.isFinite(c.x+c.y+c.z+c.e+c.hydro.skin.light))
 }
 return cells
}
module.exports={start,check}
if(require.main===module){
for(const [mode,hunters,total,pred] of [['small',true,63,9],['haven',false,63,0],['long',true,108,15]]){
 const cells=check(start(mode,hunters))
 assert.equal(cells.length,total)
 assert.equal(cells.filter(c=>c.hunter).length,pred)
}
const w=start(),c=w.basins[0].cells[0],home=c.places.records
c.age=225
w.open=false
T.tide(w)
assert(w.basins.every(b=>!b.basin.flow&&!b.basin.branch?.flow))
w.open=true
let time=0
for(const to of [1,2,3,4,3,2,1,0]){
 const from=w.basins.findIndex(p=>p.cells.includes(c))
 const m=w.basins[from].basin,gate=to<from||from===0?m:m.branch
 time+=101
 for(let j=0;j<650;j++,time++){
  for(const p of w.basins)p.t=time
  T.tide(w)
  if(gate.flow>.5)break
 }
 Object.assign(c,{x:gate.x,y:gate.y,z:gate.z})
 T.exchange(w)
 assert(w.basins[to].cells.includes(c))
 check(w)
}
assert.equal(c.places.records,home)
assert.equal(c.trips,8)
assert(w.traffic.every(n=>n>=1))
const live=start()
for(let i=0;i<450;i++){
 T.advance(live)
 if(i%20===0)check(live)
}
console.log({alive:check(live).length,traffic:live.traffic,births:live.basins.map(b=>b.births),errors:live.basins.map(b=>F.audit(b).error)})
}
