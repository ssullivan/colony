'use strict'
const N=require('./nursery'),S=require('./pursuit-study.cjs'),{habitat}=require('./reach.cjs')
const seeds=Array.from({length:6},(_,i)=>'fry-pilot-'+i)
// The original 900-tick pilot predates the long-life intervention.
const modes=['standard','small','shelter','spacing','haven']
function setup(seed,mode){
 return N.seed(habitat(seed),mode)
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(S.run(process.argv[2],process.argv[3],900,setup)))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  // Keep the historical labels for body-report. Live seas no longer
  // offer the age-immunity treatment.
  const jobs=seeds.flatMap(seed=>modes.filter(mode=>mode!=='shelter').map(mode=>[seed,mode]))
  const rows=[],fs=require('node:fs'),dir=process.env.NURSERY_CACHE
  if(dir)fs.mkdirSync(dir,{recursive:true})
  let next=0
  async function worker(){
   while(next<jobs.length){
    const i=next++,file=dir&&dir+'/'+jobs[i].join('-')+'.json'
    const saved=file&&fs.existsSync(file)
    const r=rows[i]=JSON.parse(saved?fs.readFileSync(file,'utf8'):(await exec(process.execPath,[__filename,...jobs[i]])).stdout)
    if(file&&!saved)fs.writeFileSync(file,JSON.stringify(r))
    console.error(r.seed,r.mode,r.founders.lived,r.founders.alive,r.hunters)
   }
  }
  Promise.all(Array.from({length:6},worker)).then(()=>console.log(JSON.stringify(rows)))
 }
}
module.exports={seeds,modes,setup}
