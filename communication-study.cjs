'use strict'
// Optional independent reproduction with a local, trusted copy of the
// school's tank and talking rooms. Never load the school's seed lists.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const assert=require('node:assert/strict')
const [school,room,seed,mode]=process.argv.slice(2)
assert(school&&['word','word3','accent','accent3'].includes(room))
assert(['learn','off','nudge','band','deaf'].includes(mode)&&/^\d+$/.test(seed))
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'listening-'))
try{
 for(const f of ['tank.js','talk.js'])fs.copyFileSync(path.join(school,f),path.join(dir,f))
 const depot=path.join(dir,'colony-v91')
 fs.mkdirSync(depot)
 for(const f of fs.readdirSync(__dirname))if(/\.c?js$/.test(f)||f==='experiments')
  fs.symlinkSync(path.join(__dirname,f),path.join(depot,f))
 fs.writeFileSync(path.join(depot,'version.json'),'{"colony":"v91"}')
 process.env.EDITION='v91'
 process.env.COLONY_WIDTH='960'
 const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
 function shuffle(r,values){
  const a=values.slice()
  for(let i=a.length-1;i>0;i--){
   const j=Math.floor(r()*(i+1))
   ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
 }
 const task=require(path.join(dir,'talk.js'))({mean,shuffle})[room.replace('3','')]
 task.deep=room.endsWith('3')
 const sets=task.study('astra-dev-'+seed,'learn')
 const score=task.test(sets,({p})=>{
  p.social.words=mode
  return {deaf:mode==='deaf',go:()=>null}
 })
 console.log(JSON.stringify({room,seed,mode,...score}))
}finally{
 // The temporary directory contains only the two copies and local links.
 fs.rmSync(dir,{recursive:true,force:true})
}
