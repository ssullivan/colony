'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {seeds,ticks}=require('./study.cjs'),{labels}=require('./memory')
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const mean=xs=>sum(xs)/xs.length
function report(rows){
 assert.deepEqual(rows.map(r=>r.seed),seeds)
 for(const r of rows){
  assert(r.matchedPeers&&r.ticks===ticks&&r.probes.awake>0)
  assert(r.probes.changes.every(n=>Number.isInteger(n)&&n>=0&&n<=r.probes.awake))
  assert(r.count.every((n,k)=>Number.isInteger(n)&&n>0&&n===r.count[k<4?0:4]))
  assert(r.frames>=Math.max(...r.count))
  assert(r.trusted.length===2&&r.loss.length===2)
  for(const a of [r.base,r.offset,r.sum,...r.loss,...r.trusted]){
   assert.equal(a.length,labels.length)
   assert(a.every((v,k)=>v>=0&&v<=r.count[k]))
  }
 }
 const results=labels.map((label,k)=>{
  // Paired difference of within-sea errors. 95% t interval, 11 df.
  const delta=rows.map(r=>(r.trusted[1][k]-r.trusted[0][k])/r.count[k])
  const d=mean(delta),margin=2.201*Math.sqrt(sum(delta.map(x=>(x-d)**2))/(rows.length*(rows.length-1)))
  const col=fn=>mean(rows.map(r=>fn(r)[k]/r.count[k])).toFixed(6)
  return {label,n:sum(rows.map(r=>r.count[k])),history:col(r=>r.base),offset:col(r=>r.offset),
   raw512:col(r=>r.loss[0]),raw2048:col(r=>r.loss[1]),trusted512:col(r=>r.trusted[0]),
   trusted2048:col(r=>r.trusted[1]),diff:d.toFixed(6),low:(d-margin).toFixed(6),high:(d+margin).toFixed(6)}
 })
 const probes=sum(rows.map(r=>r.probes.awake))
 const change=[0,1].map(j=>sum(rows.map(r=>r.probes.changes[j])))
 return {results,probes,change}
}
if(require.main===module){
 const dir=process.argv[2]
 const rows=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(path.join(dir,(i+1)+'.json'),'utf8'))):require('./scores.json')
 const {results,probes,change}=report(rows)
 if(dir)fs.writeFileSync(path.join(__dirname,'scores.json'),JSON.stringify(rows,null,1)+'\n')
 for(const row of results)console.log(Object.values(row).join(' | '))
 console.log({probes,change})
}
module.exports={report}
