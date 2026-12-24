'use strict'
const {create,seeds}=require('./imagination-study.cjs'),T=require('./passage')
const S=require('./silt'),trial=require('./imagination-trial'),P=require('./pond')
function run(seed){
 const w=S.enable(create(seed,'full'))
 for(let i=0;i<700;i++){
  if(i>=200){
   const list=w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter&&!c.imagine.active&&S.sense(p,c)&&P.decide(p,c).imaging))
   const c=list.sort((a,b)=>a.id-b.id)[0]
   if(c){
    const branches=[0,1,2,3].map(arm=>{
     const b=trial.begin(w,c.id,arm,1)
     while(b.step()){}
     return b
    })
    const r=trial.report(w,c.id,branches)
    if(r?.branches[3].sweep)return r
   }
  }
  T.advance(w)
 }
 return {seed,missing:true}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const r=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,r.id,r.chosen,r.branches?.[3].sweep.found,r.branches?.map(b=>b.died||b.status))
   return r
  })).then(rows=>console.log(JSON.stringify(rows,(k,v)=>typeof v==='number'?+v.toFixed(5):v)))
 }
}
module.exports=run
