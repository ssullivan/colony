'use strict'
const {run}=require('./shell-seas.cjs'),{paired}=require('./silver-report.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const seeds=Array.from({length:12},(_,i)=>'spur-'+i)
const dir=process.argv[2]
if(dir==='--one'){
 const i=+process.argv[3]
 console.log(JSON.stringify(run(seeds[i%12],'tracks',i<12?'chartNow':'chart','fork')))
}else{
 const rows=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./fork-seas.json')
 assert.equal(rows.length,24)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[i%12]);assert.equal(r.travel,i<12?'chartNow':'chart')
  assert.equal(r.mode,'tracks')
  assert(r.alive<=93&&r.route_changes<=r.route_looks&&r.route_detours<=r.route_looks)
  if(i>=12)assert(r.route_influenced<=r.route_recalled&&r.route_recalled<=r.route_looks)
  for(const [k,n] of Object.entries(r))if(!['seed','mode','travel'].includes(k))assert(Number.isInteger(n)&&n>=0)
 }
 for(const k of ['alive','finished',...Object.keys(rows[12]).filter(k=>k.startsWith('route_'))]){
  const a=rows.slice(12).map(r=>r[k]),b=rows.slice(0,12).map(r=>r[k])
  const sum=x=>x.reduce((s,v)=>s+v,0)
  console.log(k,sum(a),...(k in rows[0]?['vs',sum(b),paired(a,b)]:[]))
 }
 if(dir)fs.writeFileSync('fork-seas.json',JSON.stringify(rows,null,1)+'\n')
}
