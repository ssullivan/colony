'use strict'

const P=require('./pond'),T=require('./passage'),L=require('./language'),I=require('./integrated')
const S=require('./social'),B=require('./sea'),Body=require('./body'),E=require('./expectations'),N=require('./places')
const seeds=['delta','shelf','kelp','tide','coral','inlet','shoal','mangrove','seagrass','atoll','brine','lagoon']
function create(seed,open){
 const a=P.pond(seed,true,'deep','column',true,true)
 P.setPredation(a,true)
 N.enable(E.enable(Body.enable(B.enable(S.enable(I.enable(L.enable(a)))))))
 return T.connect(a,open)
}
function run(seed,open){
 const w=create(seed,open)
 let distress=0,exposure=0,empty=0
 for(let i=0;i<3000;i++){
  T.advance(w)
  for(const p of w.basins){
   if(!p.cells.length)empty++
   for(const c of p.cells){
    exposure++
    if(c.body.distress>.35)distress++
   }
  }
 }
 const {traffic,returns,travelers,hunters}=w
 return {seed,open,traffic,returns,travelers,hunters,exposure,distress,empty,
  residents:w.basins.map((p,i)=>({alive:p.cells.length,births:p.births-54,
   foreignLineage:p.cells.filter(c=>+(c.family>=54)!==i).length}))}
}
module.exports={create}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify([true,false].map(open=>run(process.argv[2],open))))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const result=await launch(process.execPath,[__filename,seed])
   const runs=JSON.parse(result.stdout)
   console.error(seed,runs[0].traffic)
   return runs
  })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
 }
}
