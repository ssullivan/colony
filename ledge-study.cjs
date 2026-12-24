'use strict'
const L=require('./ledges'),Trial=require('./ledge-trial'),{create}=require('./foresight-study.cjs')
const seeds=Array.from({length:12},(_,i)=>'archway-'+i)
const depths=[34,65,87,117]
function run(seed){
 const w=L.enable(create(seed,'replay'))
 const rows=['reactive','recall','swapped'].map(mode=>({mode,n:0,passes:0,steps:0,cost:0,bumps:0,reverse:0,recalled:0}))
 let lessons=0
 for(const p of w.basins){
  const walls=p.ledges.walls
  for(const c of p.cells.filter(c=>!c.hunter).slice(0,6)){
   const trained=Trial.train(p,c,walls)
   lessons+=trained.filter(x=>x!=null).length
   for(const band of [0,1])for(const z of depths){
    const tests=Trial.compare(p,c,walls,band,z,false,trained)
    for(const [j,test] of tests.entries()){
     const r=rows[j]
     r.n++;r.passes+=+test.done
     for(const k of ['steps','cost','bumps','reverse','recalled'])r[k]+=test[k]
    }
   }
  }
 }
 return {seed,lessons,rows}
}
if(require.main===module)console.log(JSON.stringify(process.argv[2]?run(process.argv[2]):seeds.map(run)))
module.exports={seeds,depths,run}
