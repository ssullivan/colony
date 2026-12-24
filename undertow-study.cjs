'use strict'

const {create}=require('./passage-study.cjs'),P=require('./pond')
const U=require('./undertow'),T=require('./passage')
// delta was used to develop the learner. Keep it out of this comparison.
const seeds=['shoal','shelf','kelp','tide','coral','inlet','mangrove','seagrass','atoll','brine','lagoon','bight']
function run(seed,mode){
 const w=U.enable(create(seed,true),mode)
 const probes={awake:0,hold:0,trend:0}
 let exposure=0
 for(let t=0;t<3000;t++){
  for(const p of w.basins){
   exposure+=p.cells.length
   if(mode!=='predict'||t%20)continue
   for(const c of p.cells){
    const a=P.decide(p,c)
    if(a.integration.next.asleep)continue
    probes.awake++
    for(const control of ['hold','trend']){
     const alt=P.decide({...p,anticipation:{...p.anticipation,mode:control}},c)
     if(['turn','thrust','dive'].some(k=>Math.abs(a[k]-alt[k])>=.01))probes[control]++
    }
   }
  }
  T.advance(w)
 }
 const score=U.metric()
 for(const p of w.basins)for(const k of Object.keys(score))score[k]+=p.anticipation.score[k]
 const {traffic,returns,travelers}=w
 return {seed,mode,exposure,traffic,returns,travelers,score,...(mode==='predict'?{probes}:{}),
  alive:w.basins.reduce((n,p)=>n+p.cells.length,0),births:w.basins.reduce((n,p)=>n+p.births-54,0)}
}
if(process.argv[2]){
 console.log(JSON.stringify(['predict','trend','hold'].map(mode=>run(process.argv[2],mode))))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(seeds.map(async seed=>{
  const result=await launch(process.execPath,[__filename,seed])
  const rows=JSON.parse(result.stdout)
  console.error(seed,rows.map(r=>r.alive))
  return rows
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
