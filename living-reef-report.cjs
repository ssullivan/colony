'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {seeds,arms,end}=require('./living-reef-study.cjs')
const {sample}=require('./living-reef-lessons.cjs')
const sum=x=>x.reduce((a,b)=>a+b,0),mean=x=>sum(x)/x.length
const count=v=>Number.isSafeInteger(v)&&v>=0
function read(dir){
 const load=name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8'))
 return {runs:seeds.map((_,i)=>Object.fromEntries(arms.map(a=>[a,load(i+1+'-'+a)]))),lessons:sample.map(i=>load('lessons/'+i))}
}
function report({runs,lessons}){
 assert.deepEqual(runs.map(r=>r.original.seed),seeds)
 assert.equal(new Set(runs.map(r=>r.original.start)).size,18)
 for(const [i,row] of runs.entries())for(const arm of arms){
  const r=row[arm]
  assert.equal(r.start,row.original.start)
  assert.equal(r.arm,arm);assert.equal(r.seed,seeds[i])
  assert.equal(r.ticks,end);assert.equal(r.n,19)
  for(const key of ['alive','adults','bites','harmful','adjusted','born','changedWires','connections','avoided','captures','watch','strikes','kills','meals','deliveries'])assert(count(r[key]))
  for(const key of ['netFood','pain','early','late'])assert(Number.isFinite(r[key]))
  assert(r.alive<=19&&r.adults<=r.born&&r.harmful<=r.bites&&r.kills<=r.strikes&&r.meals<=r.deliveries)
  assert.equal(r.adjusted===0,arm==='original')
  assert.equal(r.connections,r.born*3072);assert.equal(r.changedWires,r.born*16)
 }
 assert.deepEqual(lessons.map(r=>r.seed),sample.map(i=>seeds[i-1]))
 for(const [i,row] of lessons.entries()){
  assert.equal(row.survivors,runs[sample[i]-1].original.alive)
  assert.equal(row.windows.length,2)
  for(const tasks of row.windows){
   assert(tasks.length===2&&tasks[0].n===tasks[1].n)
   for(const task of tasks){
    assert(count(task.n)&&task.n>0&&count(task.events)&&task.events<=task.n)
    for(const key of ['history','simple','sparse'])assert(task[key]>=0&&task[key]<=task.n)
   }
  }
 }
 for(const a of arms){
  const rows=runs.map(row=>row[a])
  console.log(a,'survival %, adults, bites, harmful, food, pain per founder, bed meals/cover ticks/attempts/kills total')
  console.log(...['alive','adults','bites','harmful','netFood','pain'].map(k=>(mean(rows.map(r=>r[k]))/19*(k==='alive'?100:1)).toFixed(4)),
   ...['meals','watch','strikes','kills'].map(k=>sum(rows.map(r=>r[k]))))
 }
 for(const [a,b] of [['wide','original'],['wide','simple'],['wide','shuffle'],['guide','falseGuide']]){
  for(const k of ['alive','adults','netFood']){
   const ds=runs.map(row=>(row[a][k]-row[b][k])/19*(k==='alive'?100:1))
   const delta=mean(ds),margin=2.109816*Math.sqrt(sum(ds.map(d=>(d-delta)**2))/(18*17))
   console.log(a,b,k,...[delta,delta-margin,delta+margin].map(v=>v.toFixed(4)))
  }
 }
 for(const j of [0,1])for(const k of [0,1]){
  const vals=lessons.map(r=>r.windows[j][k]),n=sum(vals.map(x=>x.n))
  console.log(j?'late':'early',k?'meal':'danger',n,sum(vals.map(x=>x.events)),
   ...['history','simple','sparse'].map(key=>(sum(vals.map(x=>x[key]))/n).toFixed(5)))
 }
}
const dir=process.argv[2],data=dir?read(dir):require('./living-reef-results.json')
report(data)
if(dir)fs.writeFileSync(path.join(__dirname,'living-reef-results.json'),JSON.stringify(data,null,1)+'\n')
