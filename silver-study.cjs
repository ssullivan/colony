'use strict'
// A fresh matched study, independent of v55.1's longwater seeds.
const assert=require('node:assert/strict'),fs=require('node:fs')
const {setup}=require('./longevity-study.cjs'),F=require('./food-web'),L=require('./longevity'),P=require('./passage'),S=require('./shoal')
const {census}=require('./copepods.cjs')
const seeds=Array.from({length:12},(_,i)=>'returning-tide-'+i)
const duration=1500
function run(seed,mode){
 assert(S.modes.includes(mode))
 const w=F.enable(setup(seed,'long'),{shoal:mode})
 L.begin(w)
 const opening=w.basins.map(p=>p.web.opening)
 const history=[],missing=[null,null,null,null],errors=[0,0,0]
 let adults=0
 for(let t=1;t<=duration;t++){
  P.advance(w)
  let fish=0,hunters=0,pods=0,silvers=0,survivors=0
  for(const [i,p] of w.basins.entries()){
   const e=Math.abs(F.audit(p).error)
   errors[i]=Math.max(e,errors[i])
   assert(e<1e-5)
   pods+=census(p).n
   fish+=p.cells.length
   for(const c of p.cells)if(c.hunter)hunters++
   const s=p.web.shoal
   assert.equal(s.founders,6)
   assert.equal(s.bites,p.web.pods.silver)
   assert.equal(s.fish.length,s.founders+s.births-s.eaten-s.deaths)
   silvers+=s.fish.length
   for(const c of s.fish){
    if(-c.id<=s.founders)survivors++
    else if(c.age===180)adults++
   }
  }
  const counts=[fish-hunters,hunters,pods,silvers]
  counts.forEach((n,i)=>{if(n===0)missing[i]??=t})
  if(t%250===0)history.push([...counts,survivors,adults])
 }
 const schools=w.basins.map(p=>{
  const {fish,...stats}=p.web.shoal
  return {...stats,n:fish.length}
 })
 return {seed,mode,opening,history,missing,errors,schools}
}
async function batch(dir,workers){
 assert(Number.isInteger(workers)&&workers>0)
 // Refuse to mix records from different invocations.
 fs.mkdirSync(dir)
 const jobs=seeds.flatMap(seed=>S.modes.map(mode=>[seed,mode]))
 const exec=require('node:util').promisify(require('node:child_process').execFile)
 async function worker(){
  while(jobs.length){
   const [seed,mode]=jobs.shift()
   const {stdout}=await exec(process.execPath,[__filename,'--one',seed,mode])
   const r=JSON.parse(stdout)
   assert(r.seed===seed&&r.mode===mode)
   fs.writeFileSync(dir+'/'+seed+'-'+mode+'.json',stdout,{flag:'wx'})
   console.error(seed,mode)
  }
 }
 await Promise.all(Array.from({length:workers},worker))
}
if(require.main===module){
 const [cmd,a,b]=process.argv.slice(2)
 if(cmd==='--one')console.log(JSON.stringify(run(a,b)))
 else batch(cmd,Number(a||4)).catch(err=>{console.error(err);process.exitCode=1})
}
module.exports={run,seeds,duration}
