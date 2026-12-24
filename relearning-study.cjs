'use strict'
const {setup}=require('./plume-study.cjs'),R=require('./relearning'),T=require('./passage')
const seeds=['nautilus','kestrel','zephyr','nacre','cockatoo','wrasse','sandbar','rainfall','osprey','mussel','barnacle','starfish']
function run(seed,mode){
 const w=R.enable(setup(seed),mode)
 for(let t=1;t<=3000;t++)T.advance(w)
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const row={seed,mode,alive:sum(p=>p.cells.length),births:sum(p=>p.births-54),
  hunters:sum(p=>p.cells.filter(c=>c.hunter).length),bites:sum(p=>p.digestion.bites),
  bad:sum(p=>p.digestion.aversive),buds:sum(p=>p.forest.garden.eaten)}
 for(const key of ['samples','weight','fast','slow','chosen'])row[key]=sum(p=>p.relearning[key])
 return row
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(Object.keys(R.conditions).map(mode=>run(process.argv[2],mode))))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const {stdout}=await launch(process.execPath,[__filename,seed])
   const rows=JSON.parse(stdout)
   console.error(seed,rows.map(r=>r.alive))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
 }
}
module.exports={seeds,run}
