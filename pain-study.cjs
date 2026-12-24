'use strict'
const Pain=require('./pain'),T=require('./passage'),{habitat}=require('./reach.cjs')
const modes=['silent','pooled','local']
const seeds=Array.from({length:6},(_,i)=>'touch-pilot-'+i)
function test(seed,mode){
 const w=Pain.enable(habitat(seed),mode)
 const live=new Map(w.basins.flatMap(p=>p.cells.map(c=>[c,{}])))
 const row={seed,mode,n:live.size,alive:0,lived:0,hits:0,nearHits:0,reflex:0,sensed:0,somatic:0,gills:0,gut:0,peak:0}
 for(let t=1;t<=600;t++){
  T.advance(w)
  const next=new Set(w.basins.flatMap(b=>b.cells))
  for(const [c,m] of live){
   const {hits,withdrawals,levels}=c.pain
   row.lived++
   row.hits+=hits-(m.hits||0)
   if(hits>(m.hits||0)){
    if(t-m.last<=8)row.nearHits++
    m.last=t
   }
   row.reflex+=withdrawals-(m.reflex||0)
   m.hits=hits;m.reflex=withdrawals
   row.peak+=Math.max(...levels)
   row.somatic+=+(Math.max(...levels.slice(0,6))>0)
   row.gills+=+(levels[6]>0)
   row.gut+=+(levels[7]>0)
   row.sensed+=+(Math.max(...levels)>0)
   if(!next.has(c))live.delete(c)
  }
 }
 row.alive=live.size
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(test(process.argv[2],process.argv[3])))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(seed=>modes.map(m=>[seed,m])),results=[]
  let n=0
  async function worker(){
   while(n<jobs.length){
    const i=n++,r=results[i]=JSON.parse((await exec(process.execPath,[__filename,...jobs[i]])).stdout)
    console.error(r.seed,r.mode,r.hits,r.nearHits,r.alive)
   }
  }
  Promise.all(Array.from({length:3},worker)).then(()=>console.log(JSON.stringify(results)))
 }
}
module.exports={modes,seeds,test}
