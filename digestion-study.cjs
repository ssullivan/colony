'use strict'
const {create}=require('./passage-study.cjs'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),D=require('./digestion')
const seeds=['sargasso','estuary','fathom','sponge','haven','urchin','rockpool','ripples','shallows','squid','foreland','kay']
function run(seed,mode,garden=false){
 const w=D.enable(J.enable(U.enable(create(seed,true))),mode)
 if(garden)for(const p of w.basins)require('./kelp').garden(p)
 let exposure=0,nausea=0
 for(let i=0;i<3000;i++){
  T.advance(w)
  for(const p of w.basins){
   exposure+=p.cells.length
   for(const c of p.cells)if(c.gut.nausea>.35)nausea++
  }
 }
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const data={seed,mode,exposure,nausea,alive:sum(p=>p.cells.length),births:sum(p=>p.births-54),
  hunters:sum(p=>p.cells.filter(c=>c.hunter).length),crossings:w.traffic[0]+w.traffic[1]}
 for(const key of ['meals','bites','aversive','absorbed','lag','overlap','matched','ambiguous','tagged'])data[key]=sum(p=>p.digestion[key])
 if(garden)for(const key of ['grown','eaten','shed'])data[key]=sum(p=>p.forest.garden[key])
 return data
}
async function study(garden=false){
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 const runs=await Promise.all(seeds.map(async seed=>{
  const args=[__filename,seed]
  if(garden)args.push('buds')
  const {stdout}=await launch(process.execPath,args)
  const rows=JSON.parse(stdout)
  console.error(seed,rows.map(r=>r.alive))
  return rows
 }))
 console.log(JSON.stringify(runs.flat(),null,2))
}
if(require.main===module){
 const [, ,seed,habitat]=process.argv
 if(seed)console.log(JSON.stringify(Object.keys(D.policies).map(mode=>run(seed,mode,habitat==='buds'))))
 else study()
}
module.exports={study,seeds}
