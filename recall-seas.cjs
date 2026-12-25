'use strict'
const {run,seeds}=require('./grazing-seas.cjs')
const {paired}=require('./silver-report.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
const base=require('./closing-seas.json'),dir=process.argv[2]
if(dir==='--one'){
 console.log(JSON.stringify(run(seeds[+process.argv[3]],'recall')))
}else{
 const data=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./recall-seas.json')
 for(const group of [base,data])assert.deepEqual(group.map(r=>r.seed),seeds)
 for(const r of data){
  assert.equal(r.mode,'recall')
  assert(r.studentsOfTrust<=r.seekers&&r.seekers<=93&&r.searches>=r.seekers)
  assert(r.turns>=r.searches&&r.alive<=93&&r.returns<=r.searches)
  for(const k of Object.keys(r).slice(2))assert(Number.isInteger(r[k])&&r[k]>=0)
 }
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 for(const key of Object.keys(data[0]).slice(2)){
  const a=data.map(r=>r[key]),b=base.map(r=>r[key])
  console.log(key,sum(a),...(key in base[0]?['vs',sum(b),paired(a,b)]:[]))
 }
 if(dir)fs.writeFileSync('recall-seas.json',JSON.stringify(data,null,1)+'\n')
}
