'use strict'
const {read,seeds}=require('./impact-record.cjs'),B=require('./impact-brain')
const {paired}=require('./silver-report.cjs')
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const archive='impact-v80.json.gz',modes=['continue','brake','selected','brakeSame','mirror','oracle']
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length
function dataset(dir){
 if(dir){
  const rows=seeds.map((_,i)=>read(dir,i))
  fs.writeFileSync(archive,zlib.gzipSync(JSON.stringify({training:rows.slice(0,12),test:rows.slice(12)}),{level:9}))
 }
 const data=JSON.parse(zlib.gunzipSync(fs.readFileSync(archive)))
 assert.equal(data.training.length,12)
 assert.deepEqual([...data.training,...data.test].map(r=>r.seed),seeds)
 return data
}
function score({seed,events}){
 const rows=Object.fromEntries(modes.map(k=>[k,{pain:0,hit:0,contacts:0,travel:0,shift:0,cost:0}]))
 const counts=Array(6).fill(0),loss={pain:0,blindPain:0,hit:0,blindHit:0,position:0,blindPosition:0}
 for(const {x,cmd,paths} of events){
  assert(x.length===51&&x.every(Number.isFinite)&&cmd.length===6&&paths.length===6)
  const {predicted,pick}=B.compare(x,cmd)
  const avg=predicted[0].map((_,k)=>mean(predicted.map(q=>q[k])))
  const actual=paths.map(p=>{
   assert.equal(p.length,5)
   const [f,r,d,hit,pain]=p[4]
   return [f,r,d,+!!hit,+!!pain]
  })
  for(const [i,q] of predicted.entries()){
   const end=actual[i]
   loss.pain+=(q[4]-end[4])**2;loss.blindPain+=(avg[4]-end[4])**2
   loss.hit+=(q[3]-end[3])**2;loss.blindHit+=(avg[3]-end[3])**2
   loss.position+=B.distance(q,end);loss.blindPosition+=B.distance(avg,end)
  }
  counts[pick]++
  const choices=[0,1,pick,+!!pick,[0,1,3,2,5,4][pick],B.choose(actual)]
  for(const [j,k] of modes.entries()){
   const i=choices[j],q=actual[i],r=rows[k]
   r.hit+=q[3];r.pain+=q[4];r.contacts+=paths[i][4][3]
   r.travel+=Math.hypot(...q.slice(0,3));r.shift+=B.distance(q,actual[0])
   r.cost+=B.cost(q,actual[0],i)
  }
 }
 for(const k in loss)loss[k]/=6*events.length
 return {seed,n:events.length,counts,loss,...rows}
}
if(require.main===module){
 const data=dataset(process.argv[2]),rows=data.test.map(score)
 const n=rows.reduce((s,r)=>s+r.n,0)
 const sum=fn=>rows.reduce((s,r)=>s+fn(r),0)
 const perSea=(mode,k)=>rows.map(r=>r[mode][k]/r.n)
 console.log(n,'views',rows[0].counts.map((_,i)=>sum(r=>r.counts[i])))
 for(const k in rows[0].loss)console.log(k,sum(r=>r.loss[k])/12)
 for(const m of modes){
  console.log(m,...Object.keys(rows[0][m]).map(k=>+sum(r=>r[m][k]).toFixed(2)))
  for(const k of ['pain','cost'])console.log('selected minus',m,k,paired(perSea('selected',k),perSea(m,k)))
 }
 if(process.argv[2])fs.writeFileSync('impact-study.json',JSON.stringify(rows,null,1)+'\n')
 else assert.deepEqual(rows,require('./impact-study.json'))
}
module.exports={dataset,score}
