'use strict'
const {run}=require('./shell-seas.cjs'),{paired}=require('./silver-report.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const seeds=Array.from({length:12},(_,i)=>'spur-'+i)
const dir=process.argv[2],modes=['roam','scout']
function trial(i){
 const seen=new Map()
 function observe(w,t){
  for(const p of w.basins)for(const c of p.cells){
   const q=c.imagine?.journey
   if(q?.blocked&&!seen.has(c))seen.set(c,{at:t,bumps:c.rim.bumps})
   const row=seen.get(c)
   if(row&&row.at+16===t)row.contact=c.rim.bumps>row.bumps
  }
 }
 const r=run(seeds[i%12],'tracks',modes[Math.floor(i/12)],'fork',observe)
 const complete=[...seen.values()].filter(x=>x.contact!=null)
 return {...r,individuals:seen.size,observed:complete.length,contact:complete.filter(x=>x.contact).length}
}
if(dir==='--one'){
 console.log(JSON.stringify(trial(+process.argv[3])))
}else{
 const rows=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./scout-seas.json')
 assert.equal(rows.length,24)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[i%12]);assert.equal(r.travel,modes[Math.floor(i/12)])
  assert(r.route_improved<=r.route_completed&&r.route_completed+r.route_interrupted<=r.route_starts)
  assert(r.route_blockedChanges<=r.route_blockedRecall&&r.route_blockedRecall<=r.route_blocked&&r.route_blocked<=r.route_looks)
  assert(r.contact<=r.observed&&r.observed<=r.individuals&&r.individuals<=r.route_blocked)
  for(const [k,n] of Object.entries(r))if(!['seed','mode','travel'].includes(k))assert(Number.isInteger(n)&&n>=0)
 }
 if(dir)fs.writeFileSync('scout-seas.json',JSON.stringify(rows,null,1)+'\n')
 for(const k of Object.keys(rows[0]).filter(k=>k.startsWith('route_')||['individuals','observed','contact'].includes(k))){
  const a=rows.slice(12).map(r=>r[k]),b=rows.slice(0,12).map(r=>r[k])
  const sum=x=>x.reduce((s,v)=>s+v,0)
  console.log(k,sum(a),'vs',sum(b),paired(a,b))
 }
}
