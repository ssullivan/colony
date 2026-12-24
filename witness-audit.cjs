'use strict'

// At a real decision, temporarily undo the latest observed update for
// one color and run the same pure decision again. Restore before commit.
// No positions, action overrides or outcome labels enter learning.
const assert=require('node:assert/strict')
const N=require('./anemones'),R=require('./turnover'),P=require('./pond'),T=require('./passage'),D=require('./personal')
const {create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:8},(_,i)=>'lookout-'+i)
const cmd=a=>[a.turn,a.thrust,a.dive]
const different=(a,b)=>cmd(a).some((v,i)=>Math.abs(v-cmd(b)[i])>1e-6)
function run(seed,ticks=900,recognition=false){
 const w=N.enable(create(seed),recognition?'faces':'witness')
 if(recognition)require('./thickets').plant(w)
 R.cycle(w)
 const pending=new WeakMap()
 const row={seed,ticks,seen:0,ambiguous:0,recoils:0,falseAlarms:0,misses:0,eligible:0,probes:0,decisions:[]}
 const commit=D.commit,finish=R.finish,contact=N.contact
 N.contact=(p,c,a)=>{
  const ctx=c.anemone.context,before=ctx.changes?.history[0]
  contact(p,c,a)
  const entry=ctx.changes?.history[0]
  if(entry!==before&&pending.has(c))delete pending.get(c)[entry.k]
 }
 R.finish=(p,actions,model)=>{
  const observations=[]
  for(const {viewer,neighbor,kind} of p.anemones.tracks||[]){
   const c=p.cells.find(v=>v.id===viewer)
   if(!c)continue
   const ctx=c.anemone.context
   observations.push({c,neighbor,kind,previous:ctx.recent?.[kind]??null,count:ctx.changes?.seen||0})
  }
  finish(p,actions,model)
  const counted=new Set()
  for(const {c,neighbor,kind,previous,count} of observations){
   if(counted.has(c))continue
   counted.add(c)
   const ctx=c.anemone.context,added=(ctx.changes?.seen||0)-count
   if(!added)continue
   row.seen+=added
   if(observations.filter(o=>o.c===c).length!==1){
    pending.delete(c);row.ambiguous+=added;continue
   }
   const r=ctx.changes.history[0]
   assert(r.seen&&r.k===kind)
   const harmful=p.anemones.sting.includes(kind)
   if(r.level>0){row.recoils++;if(!harmful)row.falseAlarms++}
   else if(harmful)row.misses++
   // For recognition keep the same sighting but give it ordinary
   // strength. Preserve all earlier gains. The comparison changes only
   // the most recent update and expires on any new same-color lesson.
   let alternative=previous,details={}
   if(recognition){
    if(pending.has(c))delete pending.get(c)[kind]
    const {gain,trust,mark}=ctx.sources.last
    if(gain===1)continue
    const prior=previous??r.before
    alternative=prior+(r.level>0?.68:.5)*(r.level-prior)
    assert(Math.abs(ctx.recent[kind]-(prior+gain*(alternative-prior)))<1e-10)
    details={gain,trust,mark,ordinary:r.before+.9*(alternative-prior)}
    row.weighted=(row.weighted||0)+1
   }
   if(!pending.has(c))pending.set(c,[])
   pending.get(c)[kind]={previous:alternative,...details,at:p.t,neighbor,viewer:c.id,kind,harmful,
    before:r.before,after:r.after,bent:r.level>0,basin:p.basin.i}
  }
 }
 D.commit=(p,c,a)=>{
  const list=pending.get(c)
  if(list&&(a.polyp||a.declined))for(const record of list){
   if(!record||p.t-record.at>120)continue
   if(!record.tested){row.eligible++;record.tested=true}
   const k=record.kind,state=c.anemone.context.recent,keep=state[k]
   let other
   try{state[k]=record.previous;other=P.decide(p,c)}finally{state[k]=keep}
   row.probes++
   if(a.polyp?.kind===other.polyp?.kind||!different(a,other))continue
   assert(!different(P.decide(p,c),a))
   row.decisions.push({...record,t:p.t,live:a.polyp?.kind??null,undo:other.polyp?.kind??null,
    danger:p.anemones.sting.includes(k),withLesson:cmd(a),without:cmd(other)})
   delete list[k]
  }
  commit(p,c,a)
 }
 try{
  for(let t=0;t<ticks;t++)T.advance(w)
 }finally{N.contact=contact;R.finish=finish;D.commit=commit}
 return {row,w}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2]).row))
 else batch(seeds.map(s=>[s]),__filename,2).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds}
