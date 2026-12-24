'use strict'
// Use the swimmer's own delayed, unlabelled gut feedback to learn.
// Only the observer below sees true nutritional values for scoring.
const assert=require('node:assert/strict')
const D=require('./digestion'),F=require('./fanout'),T=require('./passage')
const {seeds,duration}=require('./oracle-sea.cjs')
const {create}=require('./foresight-study.cjs')
const records=require('./oracle-bites.json').output
function run(seed,mode){
 const w=F.enable(create(seed,'replay'),mode)
 const ref=records.find(r=>r.seed===seed).bites
 const stats=()=>({n:0,harm:0,base:0,sparse:0,combined:0})
 const row={seed,mode,all:stats(),prior:stats(),cold:stats(),count:0}
 const swallow=D.swallow
 D.swallow=(p,c,a,k,v)=>{
  swallow(p,c,a,k,v)
  if(c.hunter)return
  if(mode==='watch'){
   const b=ref[row.count]
   assert.equal(b[0],c.id);assert.equal(b[1],p.basin.i);assert.equal(b[2],p.t)
   assert.equal(b[4],k);assert.equal(b[9],v)
  }
  row.count++
  if(k>=3)return
  const t=c.palate.traces.at(-1).fan
  assert(t)
  const bad=+(v<0)
  for(const s of [row.all,c.fly.model.samples[k]>0?row.prior:row.cold]){
   s.n++;s.harm+=bad
   s.base+=((1-t.base)/2-bad)**2
   s.sparse+=(t.risk-bad)**2
   s.combined+=((1-t.adjusted)/2-bad)**2
  }
 }
 try{for(let i=0;i<duration;i++)T.advance(w)}finally{D.swallow=swallow}
 if(mode==='watch')assert.equal(row.count,ref.length)
 row.alive=w.basins.reduce((n,p)=>n+p.cells.length,0)
 row.credit=w.basins.reduce((n,p)=>n+p.fly.stats.credit,0)
 row.signals=w.basins.reduce((n,p)=>n+p.fly.stats.changed,0)
 return row
}
if(process.argv[2])console.log(JSON.stringify(['watch','full'].map(mode=>run(process.argv[2],mode))))
else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 const results=[]
 let cursor=0
 async function worker(){
  while(cursor<6){
   const j=cursor++
   const r=await launch(process.execPath,[__filename,seeds[j]])
   results[j]=JSON.parse(r.stdout)
   console.error(seeds[j],results[j].map(r=>r.all.n))
  }
 }
 Promise.all(Array.from({length:3},worker)).then(()=>console.log(JSON.stringify(results.flat())))
}
