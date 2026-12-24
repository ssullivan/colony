'use strict'
// Same founders, new seeds. Record several forecasts for each identical
// view before scoring against the hidden color key from two strokes ago.
const assert=require('node:assert/strict')
const N=require('./anemones'),R=require('./turnover'),P=require('./passage'),L=require('./lateral'),I=require('./mirror')
const {create}=require('./personal-study.cjs'),{plant}=require('./thickets'),{batch}=require('./curiosity-study.cjs')
const seeds=Array.from({length:16},(_,i)=>'glimpse-'+i)
const arms=['off','delay','motion','both']
function run(seed,arm){
 const w=plant(N.enable(create(seed),'faces'))
 R.cycle(w);L.enable(w);I.enable(w,arm)
 const all=()=>w.basins.flatMap(p=>p.cells)
 const founders=all().filter(c=>!c.hunter),parents=new Set(founders.map(c=>c.id))
 const row={seed,arm,n:founders.length,visits:0,stings:0,births:0,alive:0,energy:0,samples:0,
  watched:0,lost:0,held:[0,0],released:[0,0],matched:0,changed:0,loss:Object.fromEntries(Object.keys(I.modes).map(k=>[k,0]))}
 const {finish}=R,{record}=I
 const history=new Map(w.basins.map(p=>[p,[]]))
 let key
 R.finish=(p,actions,N)=>{
  const h=history.get(p)
  h.push(p.anemones.sting.slice())
  key=h.length===3?h.shift():null
  finish(p,actions,N)
 }
 I.record=(ctx,mode,held,ripple,k,age)=>{
  const level=record(ctx,mode,held,ripple,k,age)
  const y=Number(key.includes(k)),{scores}=ctx.mirror.last
  row.watched++
  if(held==null){row.lost++;return level}
  row[held?'held':'released'][y]++
  for(const [name,v] of Object.entries(scores))row.loss[name]+=(v.value-y)**2
  if(scores.motion.n)row.matched++
  if(level!==.8)row.changed++
  return level
 }
 try{
  for(let t=1;t<=900;t++){
   P.advance(w)
   for(const c of all())if(!c.age&&parents.has(c.parent))row.births++
  }
 }finally{R.finish=finish;I.record=record}
 const alive=new Set(all())
 for(const c of founders){
  row.visits+=c.anemone.visits;row.stings+=c.anemone.stings
  row.samples+=c.anemone.context.mirror?.samples??0
  if(alive.has(c)){row.alive++;row.energy+=c.e}
 }
 if(arm!=='off')assert(row.watched>row.lost&&Number.isFinite(row.loss.motion))
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,7).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms}
