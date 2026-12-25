'use strict'
const assert=require('node:assert/strict')
const P=require('./pond'),T=require('./passage'),H=require('./habitat'),C=require('./column'),N=require('./places')
function habitat(seed='delta',fresh=true){
 const a=P.pond(seed,true,'deep','column',true,true,null,fresh?36:54)
 P.setPredation(a,true)
 for(const name of ['language','integrated','social','sea','body','expectations','places'])require('./'+name).enable(a)
 const w=T.connect(a,true,fresh?36:54)
 if(fresh)T.expand(w,36)
 return install(w)
}
function install(w,varied=false){
 for(const name of ['undertow','judgment','digestion','plumes','relearning','imagination','silt','foresight','fanout','tasting','waters','ledges'])require('./'+name).enable(w,({relearning:'ordered',foresight:'replay'})[name],name==='ledges'?varied:undefined)
 for(const b of w.basins)require('./kelp').garden(b)
 return require('./orchards').enable(w)
}
function valid(w){
 const ids=new Set()
 for(const b of w.basins){
  assert.equal(b.t,w.basins[0].t)
  assert(b.sea.nutrients.every(x=>x>=0&&Number.isFinite(x)))
  for(const c of b.cells){
   assert(!ids.has(c.id))
   ids.add(c.id)
   assert(b.origins[c.root]&&c.foraging&&c.rim&&c.temporal.mind)
   assert([c.x,c.y,c.z,c.e,c.pitch].every(Number.isFinite))
  }
 }
}
function test(){
 const w=habitat('inlet',false),[a,b]=w.basins
 const c=a.cells.find(c=>c.hunter)
 c.age=222
 const park=o=>Object.assign(c,{x:o.x,y:o.y,z:o.z})
 const cross=(t,gate,dest)=>{
  for(const p of w.basins)p.t=t
  park(gate);T.exchange(w)
  assert(dest.cells.includes(c))
 }
 const record=id=>N.remember(c.places,id,'meal',.5,[],1)
 record(1)
 cross(125,a.basin,b)
 record(2)
 const mind=c.temporal.mind
 install(T.expand(w))
 const r=w.basins[2]
 assert(!r.cells.length)
 assert.equal(r.t,125)
 const second=b.basin.branch
 cross(126,second,b) // The previous crossing still has a cooldown.
 w.open=false;cross(495,second,b)
 assert.equal(second.flow,0)
 w.open=true
 const total=k=>w.basins.reduce((v,p)=>v+p.sea[k].reduce((n,x)=>n+x,0),0)
 const before=total('oxygen')
 cross(504,second,r)
 assert(Math.abs(total('oxygen')-before)<1e-9)
 assert.equal(c.places.records.length,0)
 record(3)
 cross(690,r.basin,b)
 assert.equal(c.places.records[0].at,2)
 cross(870,b.basin,a)
 assert.equal(c.places.records[0].at,1)
 assert.equal(c.temporal.mind,mind)
 assert.deepEqual(w.traffic,[1,1,1,1])
 assert.equal(w.returns,1)
 assert.equal(w.hunters,4)
 assert.equal(w.travelers,1)
 assert.deepEqual(w.events.map(e=>e.to),[0,1,2,1])
 const point={...r.basin.springs[0],z:90}
 assert(C.current(r,point)<C.current(b,point)-.7)
 assert(H.water(b,second,60).x!==undefined)
 valid(w)
 const fresh=habitat()
 const founders=fresh.basins.flatMap(b=>b.cells)
 assert.equal(founders.length,108)
 assert(fresh.basins.every(b=>b.cells.length===36))
 for(let i=0;i<2400;i++){
  T.advance(fresh)
  if(i%25===0)valid(fresh)
  if(i%300===299)console.log(i+1,fresh.traffic)
 }
 valid(fresh)
 const copy=JSON.parse(JSON.stringify(fresh))
 for(let i=0;i<5;i++){T.advance(fresh);T.advance(copy)}
 assert(JSON.stringify(copy)===JSON.stringify(fresh))
 assert(fresh.traffic.every(v=>v>0))
 console.log('Two tides, route memory, mixing, migration, live births, unique IDs and replay passed')
 console.log({ticks:fresh.basins[0].t,traffic:fresh.traffic,alive:fresh.basins.map(b=>b.cells.length),births:fresh.basins.map(b=>b.births-36)})
}
if(require.main===module)test()
module.exports={habitat,install}
