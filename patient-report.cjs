'use strict'
const {modes,seeds,roles}=require('./patient-study.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const runs=[],totals={}
for(const mode of modes){
 const summary=totals[mode]={survived:0,young:0,grazers:0,silvers:{drawn:0,avoided:0,lessons:0}}
 for(const seed of seeds){
  const r=JSON.parse(fs.readFileSync(process.argv[2]+'/'+mode+'-'+seed+'.json','utf8'))
  assert(r.mode===mode&&r.seed===seed&&r.ticks===900&&r.error<1e-5)
  const old=runs.find(row=>row.seed===seed)
  if(old){
   assert.equal(old.opening,r.opening)
   const cohort=r=>r.rows.map(x=>[x.id,x.style])
   assert.deepEqual(cohort(r),cohort(old))
  }
  runs.push(r)
  for(const k of Object.keys(summary.silvers))summary.silvers[k]+=r.silvers[k]
  summary.young+=r.hunterYoung;summary.grazers+=r.grazerFounders
  for(const h of r.rows){
   const o=summary[h.style]??={alive:0,meals:[0,0,0,0],unfed:0}
   if(h.alive){summary.survived++;o.alive++}
   if(h.meals.every(n=>!n))o.unfed++
   for(const k of ['absorbed','burn','bursts','misses','blocked','catches','empty','approaches','updates','gut','lit'])
    if(k in h)o[k]=(o[k]||0)+h[k]
   for(const k of ['meals','starts'])if(k in h){
    o[k]??=[0,0,0,0]
    h[k].forEach((v,i)=>o[k][i]+=v)
   }
  }
 }
 for(const role of roles)for(const k of ['absorbed','burn'])if(k in summary[role])summary[role][k]=+summary[role][k].toFixed(3)
}
console.log(JSON.stringify({ticks:900,prey:['copepod','mysid','silver','grazer'],starts:['wait','pulse','relocate','pursue'],totals,runs},null,1))
