'use strict'
// Replay the taste-study starts and vary only which visible contact
// the existing motion planner follows. No access to unseen candidates.
const assert=require('node:assert/strict')
const {create}=require('./foresight-study.cjs'),{branch,seeds}=require('./food-oracle.cjs')
const C=require('./cognition'),T=require('./passage')
const wrap=(d,w)=>d>w/2?d-w:d< -w/2?d+w:d
function value(p,c,target){
 const f=p.food.find(o=>wrap(o.x-c.x,960)===target.x&&wrap(o.y-c.y,720)===target.y&&o.z-c.z===target.z)
 assert(f)
 const v=f.bud!=null?26:f.hand?22:f.mineral?32:f.payload
 assert(Number.isFinite(v))
 return v
}
function focus(w,id,mode){
 const plan=C.plan
 let opportunities=0,changed=0
 C.plan=(p,c,a,targets,inspect,evade)=>{
  if(c.id===id&&!evade&&targets.length>=2&&!targets.some(t=>t.cue||t.route)){
   opportunities++
   const old=targets.reduce((best,t)=>t.weight>best.weight?t:best)
   // Range breaks ties. No changes to what the mouth can actually reach.
   let best=targets[0]
   if(mode==='informed'){
    let score=value(p,c,best)
    for(const t of targets.slice(1)){
     const v=value(p,c,t)
     if(v>score){best=t;score=v}
    }
   }
   if(best!==old)changed++
   for(const t of targets)t.weight=+(t===best)
  }
  plan(p,c,a,targets,inspect,evade)
 }
 try{
  const row=branch(w,id,'taste',0)
  return {...row,opportunities,changed}
 }finally{C.plan=plan}
}
function run(seed){
 const data=require('./food-oracle.json').find(r=>r.seed===seed)
 if(!data.taste)return {seed,missing:true}
 const w=create(seed,'replay'),{id,t,control}=data.taste
 for(let i=1;i<t;i++)T.advance(w)
 const nearest=focus(w,id,'nearest'),informed=focus(w,id,'informed')
 assert.equal(nearest.first,control.first)
 assert.equal(informed.first,control.first)
 return {seed,id,t,nearest,informed}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const result=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,result.informed?.changed)
   return result
  })).then(rows=>console.log(JSON.stringify(rows)))
 }
}
module.exports={focus,run}
