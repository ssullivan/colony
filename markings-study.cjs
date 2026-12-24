'use strict'
const T=require('./passage'),N=require('./anemones'),R=require('./turnover'),M=require('./markings')
const {plant}=require('./thickets'),{create}=require('./personal-study.cjs'),{batch}=require('./curiosity-study.cjs')
const assert=require('node:assert/strict')
const seeds=Array.from({length:16},(_,i)=>'brocade-'+i)
const arms=['scattered','record','pooled','faces']
function run(seed,arm,ticks=900){
 const mode=arm==='scattered'?'record':arm
 const w=N.enable(create(seed),mode)
 if(arm!=='scattered')plant(w)
 R.cycle(w)
 const all=()=>w.basins.flatMap(b=>b.cells)
 const founders=all().filter(c=>!c.hunter)
 const row={seed,arm,ticks,n:founders.length,seen:0,known:0,checked:0,hits:0,weighted:0,
  rated:0,loss:0,prior:0,pool:0,visits:0,stings:0,energy:0,births:0,flips:0,examples:[]}
 const parents=new Set(founders.map(c=>c.id))
 // Check the last social update of a tick on a previously scored color.
 // A threshold crossing alone does not imply a motor change.
 const {watch}=M
 M.watch=(ctx,mode,mark,k,bent,age,genes)=>{
  const gain=watch(ctx,mode,mark,k,bent,age,genes)
  if(gain!==1)ctx.sources.last.prior=ctx.recent?.[k]??null
  return gain
 }
 try{
  for(let t=1;t<=ticks;t++){
   T.advance(w)
   for(const c of all()){
    if(!c.age&&parents.has(c.parent))row.births++
    if(!parents.has(c.id))continue
    const ctx=c.anemone.context,last=ctx.sources?.last
    if(!last||last.gain===1||last.age!==c.age)continue
    const e=ctx.changes.history[0]
    if(!e.seen||e.k!==last.k||last.prior==null)continue
    const ordinary=e.before+.9*(e.level-last.prior)*(e.level>0?.68:.5)
    if((ordinary>.18)===(e.after>.18))continue
    row.flips++
    if(row.examples.length<3)row.examples.push({tick:t,id:c.id,...last,ordinary,after:e.after})
   }
  }
 }finally{M.watch=watch}
 const alive=new Set(all())
 row.alive=0
 for(const c of founders){
  const m=c.anemone,s=m.context.sources
  row.visits+=m.visits;row.stings+=m.stings
  if(alive.has(c)){row.alive++;row.energy+=c.e}
  if(!s)continue
  row.seen+=s.seen;row.known+=s.known;row.checked+=s.pool.n;row.hits+=s.pool.hits
  row.weighted+=s.changed;row.rated+=s.matched
  row.loss+=s.loss;row.prior+=s.baseline;row.pool+=s.pooled
 }
 assert(row.known<=row.seen&&row.checked<=row.seen&&row.rated<=row.known)
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2,4))))
 else batch(seeds.flatMap(s=>arms.map(m=>[s,m])),__filename,7).then(rows=>console.log(JSON.stringify(rows)))
}
module.exports={run,seeds,arms}
