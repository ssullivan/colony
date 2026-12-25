'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {arms,seeds,ticks}=require('./fitness-study.cjs')
const follow=require('./experiments/live-sparse/survival.cjs')
const sum=v=>v.reduce((n,x)=>n+x,0)
const mean=v=>sum(v)/v.length
const count=v=>Number.isInteger(v)&&v>=0
function validate(rows){
 assert.equal(rows.length,seeds.length)
 assert.equal(new Set(rows.map(row=>row.intact.start)).size,seeds.length)
 for(const [i,row] of rows.entries()){
  const {intact}=row
  assert(/^[a-f0-9]{64}$/.test(intact.start))
  for(const arm of [...arms,'wide']){
   const r=row[arm],wide=arm==='wide',end=wide?follow.ticks:ticks
   assert.equal(r.seed,seeds[i])
   assert.equal(r.start,intact.start)
   assert.equal(r.curve.length,end/300)
   let alive=93,adult=0,lo=0,hi=0
   for(const [j,[t,n,k]] of r.curve.entries()){
    assert.equal(t,(j+1)*300)
    assert(count(n)&&n<=alive&&count(k)&&k>=adult)
    hi+=300*alive;lo+=300*n
    alive=n;adult=k
   }
   if(wide){assert.equal(r.width,2048);continue}
   assert.equal(r.arm,arm);assert.equal(r.end,end);assert.equal(r.n,93)
   assert.equal(adult,r.adult)
   assert([r.born,r.eligible,r.bites,r.harm,r.lived].every(count))
   assert(r.adult<=r.eligible&&r.eligible<=r.born&&r.lived<=hi&&r.lived>=lo)
   assert(r.bites>0&&r.harm<=r.bites)
   const a=r.activity
   for(const k of ['replay','adopted','calls','recognized','samples','reversals'])assert(count(a[k]))
   assert(a.calls>0&&a.samples>0&&a.recognized<=a.calls)
   assert.equal(a.replay===0,arm==='noDream')
   assert.equal(a.recognized===0,arm==='noTrust')
  }
 }
}
// Difference is always with the circuit minus without. The independent
// observations are 24 paired seas. A founder never becomes a replicate.
function pair(x,y){
 assert.equal(x.length,24);assert.equal(y.length,24)
 const diffs=x.map((v,i)=>v-y[i]),d=mean(diffs)
 const se=Math.sqrt(sum(diffs.map(v=>(v-d)**2))/(24*23))
 const margin=2.068658*se
 return {with:mean(x),without:mean(y),delta:d,low:d-margin,high:d+margin,
  positive:diffs.filter(v=>v>0).length,equal:diffs.filter(v=>v===0).length}
}
const alive=t=>r=>100*r.curve[t/300-1][1]/93
const adult=t=>r=>r.curve[t/300-1][2]/93
const early={alive900:alive(900),adult900:adult(900)}
const metrics={adult2400:adult(2400),alive2400:alive(2400),through:r=>r.lived/93,alive1800:alive(1800),
 ...early,born:r=>r.born/93,eligible:r=>r.eligible/93,harmful:r=>r.harm/93,bites:r=>r.bites/93,
 harmfulPct:r=>100*r.harm/r.bites}
function analyze(rows){
 validate(rows)
 const results={}
 for(const arm of [...arms.slice(1),'wide']){
  const [yes,no]=arm==='wide'?[arm,'intact']:['intact',arm]
  const take=(key,fn)=>rows.map(r=>fn(r[key]))
  results[arm]={}
  for(const [label,fn] of Object.entries(arm==='wide'?early:metrics)){
   results[arm][label]=pair(take(yes,fn),take(no,fn))
  }
 }
 return results
}
function collect(dir){
 const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))
 return seeds.map((seed,i)=>Object.fromEntries([...arms,'wide'].map(key=>[key,read((i+1)+'-'+key+'.json')])))
}
if(require.main===module){
 const dir=process.argv[2],rows=dir?collect(dir):require('./fitness-results.js')
 const summary=analyze(rows)
 if(dir)fs.writeFileSync(path.join(__dirname,'fitness-results.js'),
  'const FitnessResults=[\n'+rows.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n'+
  "if(typeof module!=='undefined')module.exports=FitnessResults\n")
 for(const [name,metrics] of Object.entries(summary)){
  console.log(name,'with / without / delta / lower / upper / positive / tied')
  for(const [key,r] of Object.entries(metrics))console.log(key,...Object.values(r).map(x=>+x.toFixed(5)))
 }
}
module.exports={pair,validate,collect,analyze}
