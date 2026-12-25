'use strict'

// Observe existing v49 decisions, without steering, fitting or modifying
// the sea. Save inputs before the stroke, and labels only at settlement.
const assert=require('node:assert/strict')
const {sea}=require('../../inquiry-study.cjs')
const Personal=require('../../personal'),Social=require('../../social')
const Fan=require('../../fanout'),Passage=require('../../passage')
const axes=[4,5,1,6]
const labels=['Danger','Skin','Gill effort','Pressure','Meal after call','Danger after call','Caller reward']
const ticks=200
const seeds=Array.from({length:6},(_,i)=>'sparse-reef-'+i)
function inputs(c,a){
 const food=a.targets.find(t=>!t.route&&!t.cue)
 const r=a.contact
 const x=Fan.inputs(c,a.fan)
 const cues=[...(a.hurt?.levels.slice(0,6)??[0,0,0,0,0,0]),+a.integration.sky.hazard,
  a.turn,a.thrust,a.dive,food?.strength??0,...Array.from({length:6},(_,i)=>i===r?.k?r.level:0),
  r?.bearing??0,+(!!r?.known),r?.value??0,a.polyp?.risk??0,a.vibration?.signal??0]
 assert.equal(x.length,48);assert.equal(cues.length,22)
 assert(x.every(Number.isFinite)&&cues.every(Number.isFinite))
 return {x,cues:cues.map(v=>Math.max(-1,Math.min(1,v)))}
}
function record(seed,n=ticks,w=sea(seed,'tap')){
 const fish=w.basins.flatMap(p=>p.cells).filter(c=>!c.hunter)
 const logs=new Map(fish.map(c=>[c,{wires:c.fly.model.wires,frames:[]}]))
 const {commit}=Personal,{finish}=Social
 const pending=new WeakMap()
 const frame=(p,c,a)=>{
  const {frames}=logs.get(c)
  if(frames.at(-1)?.t!==p.t)frames.push({t:p.t,...inputs(c,a),events:[]})
  return frames.at(-1)
 }
 Personal.commit=(p,c,a)=>{
  if(!logs.has(c))return commit(p,c,a)
  const m=c.personal,prior=m.history[0]
  // Prepare social observations here, before digestion and motion. Some
  // contacts never start a window, or the observer dies before issue.
  if(a.contact&&!a.integration.next.asleep)frame(p,c,a)
  commit(p,c,a)
  const done=m.history[0]
  if(done&&done!==prior){
   // Match by start tick to the exact earlier issuance for this fish.
   const event=logs.get(c).frames.findLast(f=>f.t===done.start)?.events.find(v=>v.head===0)
   assert(event&&!event.y)
   assert.equal(p.t-done.start,Personal.delay)
   event.y=axes.map(k=>done.y[k]);event.end=p.t
  }
  const q=m.queue.at(-1)
  if(q?.start===p.t)frame(p,c,a).events.push({head:0,base:axes.map(k=>q.value[k])})
 }
 Social.finish=(p,c,a)=>{
  if(!logs.has(c))return finish(p,c,a)
  const m=c.temporal.mind.social,prev=m.pending,before=Social.last(m)
  finish(p,c,a)
  if(Social.last(m)!==before){
   const r=Social.last(m),item=pending.get(prev)
   assert(item&&!item.y)
   assert.equal(p.t-prev.start,Social.windowTicks)
   item.y=[+(r.food>0),+(prev.danger>0),(r.reward+1)/2];item.end=p.t
  }
  if(m.pending&&m.pending!==prev){
   const f=logs.get(c).frames.at(-1),r=m.pending
   assert.equal(f?.t,p.t)
   const item={head:axes.length,base:[r.forecast[0],r.forecast[1],(r.value+1)/2]}
   f.events.push(item);pending.set(r,item)
  }
 }
 try{for(let i=0;i<n;i++)Passage.advance(w)}finally{Personal.commit=commit;Social.finish=finish}
 const rows=[...logs.values()]
 for(const r of rows)r.frames=r.frames.filter(f=>f.events.length)
 return {seed,ticks:n,rows}
}
if(require.main===module){
 const fs=require('node:fs'),dir=process.argv[2]
 if(!dir)throw Error('Supply a scratch directory')
 fs.mkdirSync(dir,{recursive:true})
 for(const seed of seeds){
  const data=record(seed)
  fs.writeFileSync(dir+'/'+seed+'.json',JSON.stringify(data))
  console.log(seed,data.rows.reduce((s,r)=>s+r.frames.length,0))
 }
}
module.exports={record,seeds,labels,ticks,inputs}
