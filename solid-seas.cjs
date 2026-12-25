'use strict'
const {run}=require('./shell-seas.cjs'),{paired}=require('./silver-report.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const seeds=Array.from({length:12},(_,i)=>'spur-'+i)
const dir=process.argv[2]
if(dir==='--one'){
 console.log(JSON.stringify(run(seeds[+process.argv[3]],'tracks','solid','fork')))
}else{
 const rows=dir?seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./solid-seas.json')
 assert.deepEqual(rows.map(r=>r.seed),seeds)
 for(const r of rows){
  assert.equal(r.travel,'solid')
  assert(r.route_influenced<=r.route_recalled&&r.route_recalled<=r.route_looks&&r.alive<=93)
  for(const [k,n] of Object.entries(r))if(!['seed','mode','travel'].includes(k))assert(Number.isInteger(n)&&n>=0)
 }
 if(dir)fs.writeFileSync('solid-seas.json',JSON.stringify(rows,null,1)+'\n')
 if(fs.existsSync('fork-seas.json')){
  const base=require('./fork-seas.json').slice(12)
  assert.deepEqual(base.map(r=>r.seed),seeds)
  for(const k of ['alive','finished',...Object.keys(rows[0]).filter(k=>k.startsWith('route_'))]){
   const a=rows.map(r=>r[k]),b=base.map(r=>r[k])
   const sum=x=>x.reduce((s,v)=>s+v,0)
   console.log(k,sum(a),'vs',sum(b),paired(a,b))
  }
 }
}
