'use strict'
const {run}=require('./nest-study.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
const modes=['pulse','glance','map'],seeds=Array.from({length:12},(_,i)=>'surge-'+i)
async function batch(dir,n){
 assert(dir&&Number.isInteger(n)&&n>0)
 fs.mkdirSync(dir)
 const jobs=seeds.flatMap(seed=>modes.map(mode=>[seed,mode]))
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
 await Promise.all(Array.from({length:n},worker))
}
if(require.main===module){
 const [dir,x,y]=process.argv.slice(2)
 if(dir==='--one')console.log(JSON.stringify(run(x,y,true)))
 else batch(dir,Number(x||4)).catch(err=>{console.error(err);process.exitCode=1})
}
module.exports={seeds,modes}
