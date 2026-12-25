'use strict'
// Do confirmed matches or empty views change a later, independent search?
const fs=require('node:fs'),assert=require('node:assert/strict')
const T=require('./grazing-trial'),R=require('./recall-trial'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,j)=>'turn-learning-'+j)
const arms=['reliable','vanishing','naive']
function run(seed){
 const p=T.pool(seed)
 const pupils=p.cells.map((c,i)=>{
  const cruise=T.cruise(p,c).memory
  return arms.map(arm=>{
   const lessons=arm==='naive'?[]:R.teach(p,c,cruise,arm==='vanishing',i%2?1:-1)
   const trust=lessons.at(-1)??.75
   const tests=[]
   for(const taken of [false,true])for(const side of [-1,1]){
    const q=R.swim(p,c,cruise,'own',{trust,taken,side,turn:i%2?-1:1,surge:-.32})
    assert.equal(q.trust,trust)
    tests.push([q.turns,q.bite,+(q.seen!=null),+(q.rejected!=null)])
   }
   return {lessons,tests}
  })
 })
 return {seed,pupils}
}
const build=process.argv.includes('--run')
const data=build?seeds.map(run):require('./recall-learning.json')
assert.deepEqual(data.map(s=>s.seed),seeds)
for(const {pupils} of data){
 assert.equal(pupils.length,8)
 for(const p of pupils){
  assert.equal(p.length,3)
  for(const [j,v] of p.entries()){
   assert.equal(v.lessons.length,j===2?0:4)
   for(const weight of v.lessons)assert(weight>=0&&weight<=1)
   assert.equal(v.tests.length,4)
   assert(v.tests.slice(2).every(row=>row[1]===0&&row[2]===0))
  }
 }
}
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const values=(arm,test,key)=>data.map(s=>sum(s.pupils.flatMap(p=>p[arm].tests.slice(2*test,2*test+2).map(t=>t[key]))))
for(const [i,arm] of arms.entries()){
 const trusts=data.flatMap(s=>s.pupils.map(p=>p[i].lessons.at(-1)??.75))
 console.log(arm,'mean trust',sum(trusts)/96,'changed',trusts.filter(t=>t!==.75).length)
 for(const test of [0,1])console.log(test?'absent':'present',[0,1,2,3].map(k=>sum(values(i,test,k))))
}
for(const [test,key] of [[0,1],[1,0]])console.log('reliable - vanishing',paired(values(0,test,key),values(1,test,key)).map(x=>x/16))
if(build)fs.writeFileSync('recall-learning.json',JSON.stringify(data)+'\n')
