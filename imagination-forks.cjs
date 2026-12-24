'use strict'
const {create,seeds}=require('./imagination-study.cjs'),T=require('./passage')
const I=require('./imagination'),trial=require('./imagination-trial'),P=require('./pond')
function run(seed){
 const w=create(seed,'full')
 for(let i=0;i<600;i++){
  if(i>=500){
   // Lowest ID about to choose with rising effort, subject to the same
   // safety checks as a real decision. Confirm onset in the copied tick.
   const list=w.basins.flatMap(p=>p.cells.filter(c=>!c.imagine.active&&I.rising(c)&&P.decide(p,c).imaging))
   const c=list.sort((a,b)=>a.id-b.id)[0]
   if(c){
    const branches=I.moves.map((_,arm)=>{
     const b=trial.begin(w,c.id,arm,1)
     while(b.step()){}
     return b
    })
    const r=trial.report(w,c.id,branches)
    if(r?.onset)return r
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
   console.error(seed,r.id,r.chosen,r.branches?.map(b=>b.died||b.status))
   return r
  })).then(rows=>console.log(JSON.stringify(rows,(k,v)=>typeof v==='number'?+v.toFixed(6):v)))
 }
}
module.exports=run
