'use strict'

// Observer-only, fixed-scene wiring test. No food labels or control of
// a live swimmer. Capture the clock at entry to the current decision.
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs')
const P=require('./pond'),T=require('./passage'),Integrated=require('./integrated')
const B=require('./body'),C=require('./column'),M=require('./metaclock')
const motors=a=>[a.turn,a.thrust,a.dive]
const different=(a,b)=>a.some((v,i)=>Math.abs(v-b[i])>1e-10)

function projected(p,c,sign){
 const original=B.currents,{x,y}=c.temporal.mind
 try{
  B.currents=b=>{
   const nerves=original(b)
   if(b===c.body){nerves[0]+=.2*sign*x;nerves[1]+=.2*sign*y}
   return nerves
  }
  return P.decide(p,c)
 }finally{B.currents=original}
}

function probe(p,index,reverse,lock){
 const source=p.cells[index],copy=structuredClone(source)
 const t=copy.temporal,m=t.mind
 if(reverse){
  m.x*=-1;m.y*=-1
  t.phase=Math.atan2(m.y,m.x)
 }
 // Replace the focal animal in place to avoid sensing its duplicate.
 p.cells[index]=copy
 try{
  const before=P.decide(p,copy)
  const shadow={integrated:{...p.integrated}}
  Integrated.commit(shadow,copy,before)
  const forecast=m.forecast
  if(lock!=null)m.forecast=lock
  return {before,forecast,after:P.decide(p,copy)}
 }finally{p.cells[index]=source}
}
function run(seed='clock-inlet',ticks=191){
 const w=create(seed,'replay')
 for(let i=0;i<ticks;i++)T.advance(w)
 const original=JSON.stringify(w)
 const rows={seed,ticks,eligible:0,sleepMismatch:0,awake:0,immediate:0,
  forecast:0,subsequent:0,thrust:0,locked:0,finLight:0,projected:0,projectedOver01:0}
 for(const p of w.basins)for(const [j,c] of p.cells.entries()){
  const t=c.temporal
  if(t.asleep||!t.mind.n||(t.age+1)%M.interval)continue
  rows.eligible++
  const a=probe(p,j,false),b=probe(p,j,true)
  const asleep=r=>r.integration.next.asleep
  if(asleep(a.before)!==asleep(b.before)||asleep(a.after)!==asleep(b.after))rows.sleepMismatch++
  if([a.before,a.after,b.before,b.after].some(asleep))continue
  rows.awake++
  assert.deepEqual(a.before.integration.state,b.before.integration.state)
  assert.deepEqual(a.before.deep.outputs,b.before.deep.outputs)
  rows.immediate+=+different(motors(a.before),motors(b.before))
  rows.forecast+=+(Math.abs(a.forecast-b.forecast)>1e-10)
  rows.subsequent+=+different(motors(a.after),motors(b.after))
  rows.thrust+=+(Math.abs(a.after.thrust-b.after.thrust)>1e-10)
  const fixed=probe(p,j,true,a.forecast)
  rows.locked+=+different(motors(a.after),motors(fixed.after))
  // Isolate local light in the fin command from its other inputs.
  const dive=light=>{
   const command={...a.before}
   C.command({...p,weather:{...p.weather,light}},c,command)
   return command.dive
  }
  rows.finLight+=+(Math.abs(dive(.2)-dive(1))>1e-10)
  // Change only the experimental branch. Keep the oscillator, sleep,
  // current forecasts and random streams exactly the same.
  const x=motors(projected(p,c,1)),y=motors(projected(p,c,-1))
  rows.projected+=+different(x,y)
  rows.projectedOver01+=+x.some((v,i)=>Math.abs(v-y[i])>.01)
 }
 assert(JSON.stringify(w)===original)
 return rows
}
if(require.main===module){
 const result=run()
 assert(result.awake>0&&result.forecast>0&&result.thrust>0)
 assert(!result.immediate&&!result.locked)
 assert(result.projected&&result.finLight)
 console.log(result)
}
module.exports={run}
