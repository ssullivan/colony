'use strict'
// Compare two steering decisions at the same moment in a calibrated
// swimmer's life. The original planner resumes after the first movement.
const {create,seeds}=require('./foresight-study.cjs'),P=require('./pond'),T=require('./passage')
const Trial=require('./imagination-trial'),I=require('./imagination')
function sample(w){
 const eligible=w.basins.flatMap(p=>p.cells.filter(c=>!c.imagine.active&&c.imagine.samples[1]>=2&&
  (c.body.breath>=.08||(!c.hunter&&c.z>=20))).map(c=>({p,c}))).sort((a,b)=>a.c.id-b.c.id)
 for(const {c,p} of eligible){
  const q=P.decide(p,c).imaging
  if(!q||q.best===q.blend.rawBest||q.explore)continue
  const branches=[q.blend.rawBest,q.best].map(arm=>{
   const b=Trial.begin(w,c.id,arm,1)
   while(b.step()){}
   return b
  })
  const d=branches[0].choice(),r=Trial.report(w,c.id,branches)
  if(!r||d.explore||d.best!==q.best||d.blend.rawBest!==q.blend.rawBest)continue
  r.blend=d.blend
  r.hunter=!!c.hunter
  r.branches.forEach(b=>{
   b.path=b.path.map(pt=>pt.slice(0,5))
   delete b.cloud
   if(!b.stop&&b.path.length===121)b.cost=I.cost(c.imagine,I.horizons.map(h=>b.path[h]))
  })
  return r
 }
}
function run(seed){
 const w=create(seed,'replay'),out=[]
 for(let t=0;t<1000;t++){
  if(t>=300&&t<400&&!out.length||t>=900&&out.length<2){
   const result=sample(w)
   if(result||t===399||t===999)out.push(result||{seed,missing:true})
  }
  T.advance(w)
 }
 return out
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const rows=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,rows.map(r=>r.id))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat(),(k,v)=>typeof v==='number'?+v.toFixed(6):v)))
 }
}
module.exports={run}
