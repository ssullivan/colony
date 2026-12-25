'use strict'
const {read,seeds}=require('./release-record.cjs'),R=require('./release-touch'),pooled=require('./release-pooled')
const {paired}=require('./silver-report.cjs')
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict')
const archive='release-v81.json.gz'
const modes=['continue','coast','reverse','fixed','personal','pooled','opposite','coastSame','oracle']
const sum=xs=>xs.reduce((s,v)=>s+v,0)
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
function score({seed,audit,events},record){
 const rows=Object.fromEntries(modes.map(k=>[k,{pressure:0,pain:0,hits:0}]))
 const memory=new Map(),counts=R.names.map(()=>0)
 const error={fixed:0,personal:0,pooled:0,pain:0,pooledPain:0}
 let changed=0
 for(const e of events){
  const {id,x,cmd,y}=e
  assert(x.length===39&&x.every(Number.isFinite)&&cmd.length===8&&y.length===8)
  const m=memory.get(id)??{n:0}
  const fixed=R.compare(x,cmd),personal=m.n?R.compare(x,cmd,m.delta):fixed
  const pooledX=x.slice()
  for(const i of [0,14])pooledX.fill(sum(x.slice(i,i+14))/14,i,i+14)
  const flat=R.compare(pooledX,cmd,null,pooled)
  const truth=y.map(([touch,pain],i)=>touch+3*pain+(i ? .18:0))
  const oracle=truth.indexOf(Math.min(...truth))
  const pick=personal.pick
  const choices=[0,1,2,fixed.pick,pick,flat.pick,[0,1,3,2,5,4,7,6][pick],+!!pick,oracle]
  for(const [j,k] of modes.entries()){
   const [pressure,pain,hit]=y[choices[j]]
   rows[k].pressure+=pressure;rows[k].pain+=pain;rows[k].hits+=hit
  }
  counts[pick]++
  if(pick!==fixed.pick)changed++
  for(const [i,[pressure,pain]] of y.entries()){
   for(const [k,r] of [['fixed',fixed],['personal',personal],['pooled',flat]])
    error[k]+=(r.views[i].pressure-pressure)**2
   error.pain+=(fixed.views[i].pain-pain)**2
   error.pooledPain+=(flat.views[i].pain-pain)**2
  }
  if(record)record({...e,seed,prior:m.n,delta:m.delta,fixed,personal,flat})
  // All replays follow the recorded history. Only the command executed
  // by the original fish teaches, after scoring the current forecasts.
  memory.set(id,{delta:R.learn(m.delta,personal.views[0],y[0][0]),n:m.n+1})
 }
 for(const k in error)error[k]/=events.length*8
 assert.equal(rows.continue.hits,audit.byReason.ready)
 assert.equal(audit.hits,sum(Object.values(audit.byReason)))
 assert.equal(audit.repeats,sum(Object.values(audit.repeatReason)))
 return {seed,n:events.length,fish:memory.size,audit,counts,changed,error,...rows}
}
function report(rows){
 const total=f=>sum(rows.map(f))
 console.log('views, fish, changed',total(r=>r.n),total(r=>r.fish),total(r=>r.changed))
 console.log('choices',R.names.map((_,i)=>total(r=>r.counts[i])))
 for(const k of Object.keys(rows[0].error)){
  const ref=k.toLowerCase().includes('pain')?'pain':'fixed'
  console.log(k,total(r=>r.error[k])/12,paired(rows.map(r=>r.error[k]),rows.map(r=>r.error[ref])))
 }
 for(const k of modes){
  const diff=metric=>paired(...['personal',k].map(m=>rows.map(r=>100*r[m][metric]/r.n)))
  console.log(k,...['pressure','pain','hits'].map(j=>total(r=>r[k][j])),diff('pressure'),diff('hits'))
 }
}
if(require.main===module){
 const dir=process.argv[2],rows=dataset(dir).test.map(r=>score(r))
 if(dir)fs.writeFileSync('release-study.json',JSON.stringify(rows,null,1)+'\n')
 else assert.deepEqual(rows,require('./release-study.json'))
 report(rows)
}
module.exports={dataset,score}
