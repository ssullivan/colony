'use strict'
const N=require('./nests'),assert=require('node:assert/strict'),{run}=require('./nest-study.cjs')
const seeds=Array.from({length:12},(_,i)=>'ebb-return-'+i)
const modes=['builder','threshold','pilot','reward','fixed','myopic','explore','nudge','practised']
// Only the examiner gets to check whether there really was enough
// material. The animal has already committed its action at this point.
function study(seed,mode){
 const commit=N.commit
 const counts=()=>({early:0,ready:0,miss:0,wait:0})
 const choices={first:counts(),later:counts()},byNeed=[counts(),counts(),counts()]
 const instances=new WeakSet()
 let changes=0,updates=0
 N.commit=function(p,c,a){
  const s=p.nests,m=c.nest
  const o=a.grip?.drop?s.objects[m.load]:null
  const attempts=m.attempts
  commit(p,c,a)
  if(a.placement==null)return
  const b=s.sites[o.bed],press=m.attempts>attempts
  const enough=s.objects.filter(v=>v.bed===o.bed).length>=b.need
  const key=press?(enough?'ready':'early'):(enough?'miss':'wait')
  choices[instances.has(c)?'later':'first'][key]++
  instances.add(c)
  byNeed[b.need-2][key]++
  if(m.credit){
   changes+=+m.credit.last.changed
   updates+=+m.credit.last.updated
  }
 }
 try{
  const r=run(seed,mode,true)
  return {...r,choices,byNeed,changes,updates}
 }finally{N.commit=commit}
}
if(require.main===module){
 const [i,mode]=process.argv.slice(2)
 assert(seeds[i]&&modes.includes(mode))
 console.log(JSON.stringify(study(seeds[i],mode)))
}
module.exports={modes,seeds,study}
