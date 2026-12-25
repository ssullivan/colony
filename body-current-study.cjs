'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const R=require('./body-current'),{paired}=require('./silver-report.cjs')
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
const seeds=Array.from({length:12},(_,i)=>'two-motions-'+i)
const conditions=[[.70,.40],[1.30,.64],[.85,.64],[1.15,.40]]
function trial(p,i,factor,request){
 const {maxDelta,views,rows,frames}=R.run(p,i,factor,request)
 assert(maxDelta<1e-9&&views>0)
 for(const frame of frames.slice(0,R.change))assert.deepEqual(frame.fish[0],frame.fish[1])
 const [a,b]=rows
 for(const row of rows){
  for(const k of R.modes){
   const r=row[k]
   for(const n of Object.values(r).flat())assert(Number.isFinite(n))
   assert.equal(r.travel.length,12)
   assert(r.applied>=0&&r.applied<=1)
  }
 }
 for(const k of ['learn','freeze'])assert.equal(a[k].applied,b[k].applied)
 for(const [x,y] of [[a,b],[b,a]]){
  for(const k of ['body','prior','drift','applied','predicted'])assert.equal(x.split[k],y.swap[k])
 }
 return {maxDelta,views,rows:rows.map(row=>Object.fromEntries(R.modes.map(k=>{
  const {travel,...scores}=row[k]
  return [k,scores]
 })))}
}
function run(seed){
 const p=R.lane(seed)
 return {seed,conditions:conditions.map(([factor,request])=>({factor,request,
  trials:p.cells.map((_,i)=>trial(p,i,factor,request))}))}
}
function report(data){
 assert.equal(data.length,12)
 for(const [i,d] of data.entries()){
  assert.equal(d.seed,seeds[i]);assert.equal(d.conditions.length,conditions.length)
  for(const [j,c] of d.conditions.entries()){
   assert.deepEqual([c.factor,c.request],conditions[j]);assert.equal(c.trials.length,8)
   for(const t of c.trials){
    assert(t.views>0&&t.maxDelta<1e-9)
    const [a,b]=t.rows
    assert.equal(a.learn.applied,b.learn.applied)
    assert.equal(a.split.applied,b.swap.applied)
    assert.equal(b.split.applied,a.swap.applied)
    for(const row of t.rows)for(const k of R.modes){
     const r=row[k]
     assert.equal(r.error,Math.abs(r.late/r.target-1))
     assert(Number.isFinite(r.predicted)&&r.actual>0)
    }
   }
  }
 }
 const values=(mode,read)=>data.map(s=>mean(s.conditions.flatMap(c=>c.trials.map(t=>read(t.rows.map(r=>r[mode]),c.factor)))))
 const error=rows=>mean(rows.map(r=>r.error))
 for(const k of R.modes){
  const fin=values(k,rows=>rows[0].error),water=values(k,rows=>rows[1].error)
  const forecast=values(k,rows=>mean(rows.map(r=>Math.abs(r.predicted/r.actual-1))))
  const correct=values(k,([a,b],factor)=>Number((a.applied-b.applied)*(1-factor)>0))
  console.log(k,{fin:mean(fin),water:mean(water),error:mean(values(k,error)),prediction:mean(forecast),ordered:mean(correct)})
  if(k!=='split')console.log('paired difference',paired(values('split',error),values(k,error)))
 }
 console.log('max matched distance error',Math.max(...data.flatMap(r=>r.conditions.flatMap(c=>c.trials.map(t=>t.maxDelta)))))
}
const fresh=process.argv[2]==='--run'
const rows=fresh?seeds.map(run):require('./body-current-results.json')
report(rows)
if(fresh)fs.writeFileSync('body-current-results.json',JSON.stringify(rows)+'\n')
