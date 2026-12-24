'use strict'
const S=require('./pursuit-study.cjs'),Pain=require('./pain'),G=require('./grounds')
const seeds=Array.from({length:6},(_,i)=>'grounds-pilot-'+i)
const modes=['off','patch']
function run(seed,mode){
 let w
 const row=S.run(seed,mode,600,()=>w=G.enable(Pain.enable(S.world(seed,'blend')),mode))
 const count=key=>w.basins.reduce((n,p)=>n+(p.grounds?.[key]||0),0)
 row.patch={caught:count('caught'),pending:count('pending'),released:count('released'),eaten:count('eaten'),returns:count('returns')}
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(...process.argv.slice(2))))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(seed=>modes.map(m=>[seed,m])),results=[]
  let n=0
  async function worker(){
   while(n<jobs.length){
    const i=n++,r=results[i]=JSON.parse((await exec(process.execPath,[__filename,...jobs[i]])).stdout)
    console.error(r.seed,r.mode,r.founders.twice,r.founders.clean,r.patch.returns)
   }
  }
  Promise.all(Array.from({length:3},worker)).then(()=>console.log(JSON.stringify(results)))
 }
}
module.exports={modes,seeds,run}
