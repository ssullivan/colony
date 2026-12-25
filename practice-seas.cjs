'use strict'
const {run,seeds}=require('./grazing-seas.cjs')
const {paired}=require('./silver-report.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
const original=require('./grazing-seas.json')
const dir=process.argv[2]
if(dir==='--one'){
 const i=+process.argv[3]
 console.log(JSON.stringify(run(seeds[i],process.argv[4]==='reset'?'reset':'practice')))
}else{
 const reset=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/reset-'+i+'.json'))):require('./practice-reset.json')
 assert.deepEqual(reset.map(r=>r.seed),seeds)
 assert(reset.every(r=>r.mode==='reset'&&r.alive<=93&&r.students<=93&&r.repeat<=r.students))
 const data=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./practice-seas.json')
 assert.equal(data.length,seeds.length)
 data.forEach((r,i)=>{
  assert.equal(r.mode,'practice')
  assert.equal(r.seed,seeds[i])
  assert(r.early<=r.first&&r.early<=r.calibrated&&r.calibrated<=93&&r.first<=93)
  for(const k of Object.keys(r).slice(2))assert(Number.isInteger(r[k])&&r[k]>=0)
 })
 for(const key of Object.keys(data[0]).slice(2)){
  const vals=data.map(r=>r[key])
  console.log(key,vals.reduce((a,b)=>a+b,0))
  if(key in original[0])for(const mode of ['reset','slow','learn']){
   const base=mode==='reset'?reset:original.filter(r=>r.mode===mode)
   assert.deepEqual(base.map(r=>r.seed),seeds)
   const v=base.map(r=>r[key])
   console.log(' vs',mode,v.reduce((a,b)=>a+b,0),paired(vals,v))
  }
 }
 if(dir)fs.writeFileSync('practice-reset.json',JSON.stringify(reset,null,1)+'\n')
 if(dir)fs.writeFileSync('practice-seas.json',JSON.stringify(data,null,1)+'\n')
}
