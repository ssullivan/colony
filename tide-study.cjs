'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),{paired}=require('./silver-report.cjs')
const data=require('./visibility-v78.json'),G=require('./grazing-trial'),T=require('./wayfinding-trial'),F=require('./tide-class')
const modes=['school','novice','slowSchool','level','inspect','roam'],waters=['clearing','clouding']
const metrics=['blocked','waits','correct','arrivals','clean','contacts','ticks','spent']
function run({seed},index){
 const pool=G.pool(seed),r={seed}
 const students=Object.fromEntries(modes.map(k=>[k,F.student(data,k)]))
 for(const water of waters)r[water]=Object.fromEntries(modes.map(k=>[k,Object.fromEntries(metrics.map(j=>[j,0]))]))
 for(const c of pool.cells){
  const practice=T.practice(pool,c)
  for(const heading of [-.12,.12])for(const side of [-1,1])for(const water of waters)for(const mode of modes){
   const s=r[water][mode]
   const q=F.swim(pool,c,mode,data,{student:students[mode],index,water,heading,side,practice})
   s.blocked+=+q.firstBlocked;s.waits+=+q.waiting;s.correct+=+q.correct;s.arrivals+=+q.arrived
   s.clean+=+(q.arrived&&!q.bumps);s.contacts+=q.bumps;s.ticks+=q.ticks;s.spent+=q.spent
  }
 }
 return r
}
const rows=process.argv.includes('--run')?data.test.map(run):require('./tide-study.json')
assert.deepEqual(rows.map(r=>r.seed),data.test.map(t=>t.seed))
for(const water of waters)for(const mode of modes){
 const batch=rows.map(r=>r[water][mode])
 for(const s of batch){
  for(const k of metrics)assert(Number.isInteger(s[k])&&s[k]>=0)
  assert.equal(s.blocked,32);assert(s.waits<=32&&s.correct<=32&&s.arrivals<=32&&s.clean<=s.arrivals&&s.ticks<=32*115)
 }
 console.log(water,mode,...metrics.map(k=>batch.reduce((n,s)=>n+s[k],0)))
 if(['novice','roam'].includes(mode))for(const k of ['correct','clean','ticks']){
  const scale=(k==='ticks'?1:100)/32
  console.log(k,paired(rows.map(r=>r[water].school[k]*scale),batch.map(s=>s[k]*scale)))
 }
}
if(process.argv.includes('--run'))fs.writeFileSync('tide-study.json',JSON.stringify(rows,null,1)+'\n')
