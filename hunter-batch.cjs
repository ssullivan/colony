'use strict'
// One child per sea and condition. Keep the number of active workers
// bounded even when collecting both long and short comparisons.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const runs={
 draw:['hunter-study.cjs','draw','10000'],
 fry:['hunter-study.cjs','fry','10000'],
 early:['hunter-study.cjs','hunt','1000'],
 overlap:['transition-study.cjs'],
 diagnostic:['transition-study.cjs','diagnostic'],
 shoal:['copepods.cjs','shoal'],
 learn:['copepods.cjs','learn'],
 mute:['copepods.cjs','mute'],
 pods:['copepods.cjs']
}
async function batch(root,count,arms){
 assert(root&&Number.isSafeInteger(count)&&count>0)
 const jobs=[]
 for(const arm of arms){
  assert(Object.hasOwn(runs,arm))
  fs.mkdirSync(path.join(root,arm),{recursive:true})
  for(let i=0;i<12;i++)jobs.push([arm,i])
 }
 let at=0
 async function worker(){
  while(at<jobs.length){
   const [arm,i]=jobs[at++],seed='longwater-'+i
   const [script,...args]=runs[arm],base=path.join(root,arm,String(i))
   const file=base+'.json'
   if(script==='hunter-study.cjs')args.push(base+'.bin')
   const saved=fs.existsSync(file)
   let raw
   if(saved)raw=fs.readFileSync(file,'utf8')
   else{
    const work=exec(process.execPath,[path.join(__dirname,script),seed,...args])
    work.child.stderr.on('data',chunk=>process.stderr.write(chunk))
    raw=(await work).stdout
   }
   const result=JSON.parse(raw)
   for(const r of [result].flat()){
    assert.equal(r.seed,seed)
    assert.equal(r.end,script==='transition-study.cjs'?500:script==='copepods.cjs'?1500:+args[1])
    if(script==='hunter-study.cjs')assert.equal(r.mode,args[0])
   }
   if(!saved){
    fs.writeFileSync(file+'.tmp',raw)
    fs.renameSync(file+'.tmp',file)
   }
   console.error(seed,arm,saved?'cached':'complete')
  }
 }
 await Promise.all(Array.from({length:count},worker))
}
const [, ,root,count='4',...arms]=process.argv
batch(root,Number(count),arms.length?arms:Object.keys(runs)).catch(e=>{console.error(e);process.exitCode=1})
