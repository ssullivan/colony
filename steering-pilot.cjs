'use strict'
// Optional retrospective analysis of the two v49 pilot exports.
// Usage: node steering-pilot.cjs path/to/life.json path/to/followup.jsonl
const fs=require('node:fs'),assert=require('node:assert/strict')
function pilot(life,follow){
 const indexes=(rows,name)=>{
  const out=new Map()
  for(const row of rows)if(row.arm===name){
   if(out.has(row.seed))assert.deepEqual(out.get(row.seed),row,'Conflicting duplicate '+row.seed)
   out.set(row.seed,row)
  }
  return out
 }
 const long='slow + x0.6 + guard',aim='long lives + pursuit',wipe=' | lessons erased'
 const arms=[indexes(life,long),indexes(life,long+wipe),indexes(follow,aim),indexes(follow,aim+wipe),indexes(follow,'long lives')]
 const seeds=Array.from({length:12},(_,i)=>'elder-'+i)
 const pairs=seeds.map(seed=>{
  const [standard,erased,pursuit,blank,check]=arms.map(m=>m.get(seed))
  assert(standard&&erased&&pursuit&&blank&&check,'Missing comparison '+seed)
  for(const key of ['med','a900','a1800','births','pop','starved','hunted','re']){
   assert.deepEqual(standard[key],check[key],'Long lives control mismatch in '+seed)
  }
  return {seed,standard,erased,pursuit,blank}
 })
 const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length
 const stats=xs=>{
  const n=xs.length,m=mean(xs)
  const half=2.201*Math.sqrt(mean(xs.map(x=>(x-m)**2))/(n-1))
  return [m,m-half,m+half].map(x=>+x.toFixed(3))
 }
 for(const k of ['a900','a1800']){
  const blend=pairs.map(r=>100*(r.standard[k]-r.erased[k]))
  const aim=pairs.map(r=>100*(r.pursuit[k]-r.blank[k]))
  const steering=pairs.map(r=>100*(r.pursuit[k]-r.standard[k]))
  const change=aim.map((a,i)=>a-blend[i])
  console.log(k,'percentage points [mean, lower, upper] across',pairs.length,'matched seeds')
  console.log('Pursuit minus blend with lessons',stats(steering))
  console.log('Blend',stats(blend),'Pursuit',stats(aim),'Difference',stats(change),'positive',change.filter(d=>d>0).length)
 }
}
if(require.main===module)pilot(JSON.parse(fs.readFileSync(process.argv[2])),fs.readFileSync(process.argv[3],'utf8').trim().split(/\r?\n/).map(JSON.parse))
