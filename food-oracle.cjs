'use strict'
// Observer-only tests against the combined v32 controller. The site never
// imports this file. A branch intervenes in one animal in a private world.
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs')
const I=require('./imagination'),D=require('./digestion'),S=require('./silt')
const T=require('./passage'),P=require('./pond'),{find}=require('./judgment-trial')
const seeds=['oarweed','blenny','periwinkle','razorclam','wrasse','coquina','hake','nori','plaicefin','limpetrock','oysterbed','conger']
const horizons={patch:120,taste:360}
function bite(p,c,a){
 if(c.hunter||a.meal<0)return
 const f=p.food[a.meal]
 if(f.bud==null&&!f.hand&&!f.mineral&&Number.isFinite(f.payload))return f
}
// Execute the unchanged world with instrumentation scoped to this branch.
// A rejected meal stays in the water. Other animals can still take it.
function branch(start,id,kind,arm){
 const w=structuredClone(start),{c}=find(w,id),t=w.basins[0].t
 const out={arm,ticks:0,bites:0,negative:0,payload:0,absorbed:0,fees:0,refused:0,hunger:0,nausea:0}
 const plan=I.plan,swallow=D.swallow,tick=D.tick,sweep=S.sweep
 if(kind==='patch')c.imagine.override=arm
 I.plan=(p,o,a)=>{
  if(o===c&&kind==='taste'){
   const f=bite(p,o,a)
   if(p.t===t+1&&f)out.first=f.payload
   if(arm&&f?.payload<0){a.meal=-1;out.refused++}
  }
  plan(p,o,a)
  if(o===c&&kind==='patch'&&p.t===t+1&&a.imaging?.grit){
   const i=S.patch(p,c)
   out.patch=i;out.full=p.silt.cache[i]>=S.meal
   out.usual=a.imaging.intended
   out.actual=a.imaging.arm
  }
 }
 S.sweep=(p,o,a)=>{
  if(c===o)out.fees+=S.fee
  sweep(p,o,a)
  if(c===o&&p.t===t+1&&kind==='patch'){
   const r=p.silt.recent[0]
   out.recovery=r?.id===id&&r.t===p.t?r:null
  }
 }
 D.swallow=(p,o,a,k,v)=>{
  if(o===c){
   out.bites++;out.payload+=v
   if(v<0)out.negative++
  }
  swallow(p,o,a,k,v)
 }
 D.tick=(p,o)=>{
  const before=o.e
  tick(p,o)
  if(o===c)out.absorbed+=o.e-before
 }
 try{
  for(let i=0;i<horizons[kind];i++){
   T.advance(w)
   if(!find(w,id)){out.died=i+1;break}
   out.ticks++
   out.hunger+=c.body.hunger;out.nausea+=c.gut.nausea
  }
 }finally{I.plan=plan;S.sweep=sweep;D.swallow=swallow;D.tick=tick}
 out.net=out.absorbed-out.fees
 return out
}
function sample(w,kind){
 const list=w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter&&(kind==='taste'||
  !c.imagine.active&&S.sense(p,c))).map(c=>({c,p}))).sort((a,b)=>a.c.id-b.c.id)
 for(const {c,p} of list){
  const a=P.decide(p,c),q=a.imaging
  if(kind==='taste'?!bite(p,c,a):!q?.grit)continue
  const arms=kind==='taste'?[0,1]:[q.arm===3?0:q.arm,3]
  const control=branch(w,c.id,kind,arms[0])
  if(kind==='taste'?control.first==null:control.actual!==arms[0]||control.usual!==q.arm)continue
  const test=branch(w,c.id,kind,arms[1])
  if(kind==='patch'){
   assert.equal(test.actual,3);assert.equal(test.usual,q.arm)
   assert.equal(test.patch,control.patch);assert.equal(test.full,control.full)
  }else assert.equal(test.first,control.first)
  return {kind,id:c.id,t:p.t+1,basin:p.basin.i,control,test}
 }
}
function run(seed){
 const w=create(seed,'replay'),patch=[]
 const seen=new Map(),deaths=[],grazers=new Map()
 let taste
 const swallow=D.swallow
 function observe(p,c,a,k,v){
  if(!c.hunter){
   const row=grazers.get(c.id)??{bites:0,negative:0,harm:0}
   row.bites++
   if(v<0){row.negative++;row.harm-=v}
   grazers.set(c.id,row)
  }
  swallow(p,c,a,k,v)
 }
 let offers=0,full=0,swept=0
 const plan=I.plan
 function count(p,c,a){
  plan(p,c,a)
  if(!c.hunter&&a.imaging?.grit){
   offers++
   if(p.silt.cache[S.patch(p,c)]>=S.meal)full++
   if(a.imaging.arm===3)swept++
  }
 }
 for(let t=0;t<800;t++){
  if(t>=100&&t<360&&!taste)taste=sample(w,'taste')
  if(t===360&&!patch.length)patch.push(null)
  if(t>=100&&t<360&&!patch.length||t>=400&&t<660&&patch.length===1){
   const row=sample(w,'patch')
   if(row)patch.push(row)
  }
  const before=w.basins.flatMap(p=>p.cells)
  for(const c of before)if(!c.hunter)seen.set(c.id,c)
  D.swallow=observe;I.plan=count
  try{T.advance(w)}finally{D.swallow=swallow;I.plan=plan}
  for(const c of before)if(!c.hunter&&!find(w,c.id))deaths.push({age:c.age,bites:grazers.get(c.id)?.bites||0})
 }
 const alive=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter)
 const total=k=>Array.from(grazers.values()).reduce((n,r)=>n+r[k],0)
 return {seed,taste,patch,offers,full,swept,seen:seen.size,alive:alive.length,deaths,
  bites:total('bites'),harm:total('harm'),negative:total('negative')}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const result=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,result.taste?.id,result.patch.map(r=>r?.id))
   return result
  })).then(rows=>console.log(JSON.stringify(rows)))
 }
}
module.exports={run,branch,sample,seeds,horizons}
