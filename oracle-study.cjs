'use strict'
const {seeds,modes,run}=require('./oracle-sea.cjs')
const fs=require('node:fs'),path=require('node:path')
const cache=process.env.COLONY_CHECKPOINTS
function start(seed){
 const rows=[]
 for(const mode of modes){
  const file=cache&&path.join(cache,seed+'-'+mode+'.json')
  if(file&&fs.existsSync(file)){rows.push(JSON.parse(fs.readFileSync(file)));continue}
  const row=run(seed,mode)
  rows.push(row)
  if(file){
   fs.writeFileSync(file+'.tmp',JSON.stringify(row))
   fs.renameSync(file+'.tmp',file)
  }
 }
 return rows
}
async function study(){
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 if(cache)fs.mkdirSync(cache,{recursive:true})
 const results=[]
 let cursor=0
 const worker=async()=>{
  while(cursor<seeds.length){
   const j=cursor++,seed=seeds[j]
   const result=await launch(process.execPath,[__filename,seed])
   results[j]=JSON.parse(result.stdout)
   console.error(seed,'done')
  }
 }
 const limit=Math.max(1,Math.min(seeds.length,Number(process.env.COLONY_WORKERS)||8))
 await Promise.all(Array.from({length:limit},worker))
 console.log(JSON.stringify(results.flat()))
}
if(process.argv[2])console.log(JSON.stringify(start(process.argv[2])))
else study()
