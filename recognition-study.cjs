'use strict'
// Observer counters for opportunities to learn from repeated visual encounters.
// No update is delivered to the fish by this audit.
const N=require('./anemones'),R=require('./turnover'),T=require('./passage')
const {create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:8},(_,i)=>'lookout-'+i)
function run(seed,mode='original',ticks=900){
 const w=N.enable(create(seed),'witness')
 R.cycle(w)
 if(mode==='gardens')require('./thickets').plant(w)
 const row={seed,mode,ticks,seen:0,repeated:0,checked:0,known:0,knownFresh:0,unique:0,visits:0,
  stayed:0,correct:0,visitors:0}
 const seen=new WeakMap(),pairs=new Set()
 const {finish}=R,{contact}=N
 N.contact=(p,c,a)=>{
  const ctx=c.anemone.context,before=ctx.changes?.history[0]
  contact(p,c,a)
  const entry=ctx.changes?.history[0]
  if(entry===before)return
  row.visits++
  const m=seen.get(c)
  if(!m)return
  const last=m.wait[entry.k]
  if(!last||p.t-last.t>180)return
  m.wait[entry.k]=null
  m.checked.set(last.id,p.t)
  row.checked++
  if(last.bent===(entry.level>.15))row.correct++
 }
 R.finish=(p,actions,model)=>{
  if(p.anemones.tracks)for(const r of p.anemones.tracks){
   const c=p.cells.find(v=>v.id===r.viewer),n=p.cells.find(v=>v.id===r.neighbor)
   if(!c||!n||!R.sight(p,c,n,actions.get(c)))continue
   if(!seen.has(c)){
    seen.set(c,{all:new Map(),checked:new Map(),wait:[]})
    row.visitors++
   }
   const m=seen.get(c),t=p.t
   row.seen++
   const old=m.all.get(n.id)
   if(old){row.repeated++;if(t-old<=180)row.stayed++}
   if(m.checked.has(n.id)){row.known++;if(t-m.checked.get(n.id)<=180)row.knownFresh++}
   m.all.set(n.id,t)
   pairs.add(c.id+'-'+n.id)
   m.wait[r.kind]={id:n.id,t,bent:!!actions.get(n)?.withdraw}
  }
  finish(p,actions,model)
 }
 try{for(let i=0;i<ticks;i++)T.advance(w)}finally{R.finish=finish;N.contact=contact}
 row.unique=pairs.size
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else batch(seeds.flatMap(s=>['original','gardens'].map(m=>[s,m])),__filename,4).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds}
