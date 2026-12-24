'use strict'
// Keep locomotion, water chemistry and the opening reflex in both
// conditions. Only the ability to steer using remembered pressure varies.
const L=require('./ledges'),M=require('./tasting'),W=require('./waters')
const study=require('./tasting-study.cjs')
const seeds=Array.from({length:6},(_,i)=>'sea-window-'+i)
function run(seed,mode){
 let w,founders
 const r=study.run(seed,mode,{
  setup(world){
   w=L.enable(W.enable(M.enable(world)),mode)
   founders=w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter))
  },observe(){}
 })
 const sum=key=>founders.reduce((n,c)=>n+c.rim[key],0)
 const count=key=>founders.filter(c=>c.rim[key]).length
 return {...r,recalls:sum('recalls'),users:count('recalls'),learners:count('looks'),looks:sum('looks'),
  reverse:sum('reverse'),backers:count('reverse'),bumps:sum('bumps')}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else{
  const exec=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(s=>['reactive','recall'].map(m=>[s,m])),rows=[]
  let next=0
  async function worker(){
   while(next<jobs.length){
    const i=next++
    const r=rows[i]=JSON.parse((await exec(process.execPath,[__filename,...jobs[i]])).stdout)
    console.error(r.seed,r.mode,r.learners,r.users,r.reverse,r.bumps,r.alive)
   }
  }
  Promise.all(Array.from({length:4},worker)).then(()=>console.log(JSON.stringify({ticks:study.ticks,rows})))
 }
}
module.exports={seeds}
