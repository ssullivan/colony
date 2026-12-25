'use strict'
const G=require('./grazing-trial'),T=require('./wayfinding-trial')
const assert=require('node:assert/strict'),fs=require('node:fs'),{paired}=require('./silver-report.cjs')
const trim=!process.argv.includes('--drift'),file=trim?'route-study.json':'route-drift.json'
const modes=['plan','short','direct','mirror','gap']
function run(seed){
 const pool=G.pool(seed)
 const results=Object.fromEntries(modes.map(mode=>[mode,{arrivals:0,clean:0,contacts:0,changes:0,near:0,ticks:0}]))
 for(const c of pool.cells){
  const practice=T.practice(pool,c)
  for(const side of [-1,1])for(const heading of [-.16,.16])for(const size of [26,36]){
   for(const mode of modes){
    const s=results[mode],r=T.swim(pool,c,mode,{practice,side,heading,size,trim})
    s.arrivals+=+r.arrived;s.clean+=+(r.arrived&&!r.bumps);s.contacts+=r.bumps
    s.near+=+(r.first===-side);s.changes+=r.changes;s.ticks+=r.ticks
   }
  }
 }
 return {seed,...results}
}
const seeds=Array.from({length:12},(_,i)=>'detour-'+i)
const rows=process.argv.includes('--run')?seeds.map(run):require('./'+file)
assert.deepEqual(rows.map(r=>r.seed),seeds)
for(const mode of modes){
 for(const key of Object.keys(rows[0][mode])){
  const a=rows.map(r=>r[mode][key])
  assert(a.every(v=>Number.isInteger(v)&&v>=0))
  console.log(mode,key,a.reduce((a,b)=>a+b,0),paired(rows.map(r=>r.plan[key]),a))
 }
}
if(process.argv.includes('--run'))fs.writeFileSync(file,JSON.stringify(rows,null,1)+'\n')
