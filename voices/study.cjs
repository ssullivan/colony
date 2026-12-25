'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {fit,models}=require('./decoder'),{names}=require('./recorder')
const dir=process.argv[2]
function train(dir){
 const rows=Array.from({length:12},(_,i)=>{
  const r=JSON.parse(fs.readFileSync(path.join(dir,(i+1)+'.json'),'utf8'))
  assert.equal(r.seed,'signal-water-'+(i+1));assert.equal(r.ticks,640);assert.equal(r.basin,0)
  assert(r.samples.length>0&&r.samples.length<8192)
  return r
 })
 const train=rows.slice(0,8).flatMap(r=>r.samples),test=rows.slice(8).flatMap(r=>r.samples)
 const stats=fit(train,test)
 const seas=rows.map(({samples,...summary})=>({...summary,n:samples.length}))
 return {seas,stats}
}
const data=dir?train(dir):require('./results.json')
const {stats,seas}=data
assert.equal(seas.length,12)
for(const key of ['sent','heard','changed'])console.log(key,[0,1,2].map(k=>seas.reduce((s,r)=>s+r[key][k],0)))
console.log('Training',stats.train,'held out',stats.test,...models)
names.forEach((name,k)=>console.log(name,stats.events[k],...models.map(m=>stats.loss[m][k].toFixed(5))))
if(dir)fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(data,null,1)+'\n')
