'use strict'
const {setup}=require('./plume-study.cjs'),R=require('./relearning'),T=require('./passage'),I=require('./imagination')
// Separate from the two sets used to test motor interventions.
const seeds=['razorfish','lamprey','snapper','char','brill','turbot','skate','plaice','ling','eelgrass','perch','saithe']
function create(seed,mode){
 const w=R.enable(setup(seed),'ordered')
 return mode==='v30'?w:I.enable(w,mode)
}
function run(seed,mode){
 const w=create(seed,mode)
 let ticks=0,distress=0
 for(let t=1;t<=3000;t++){
  T.advance(w)
  for(const p of w.basins)for(const c of p.cells){
   ticks++
   distress+=+(c.body.distress>.12)
  }
 }
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const alive=sum(p=>p.cells.length),births=sum(p=>p.births-54)
 const row={seed,mode,ticks,distress,alive,births,deaths:108+births-alive,hunters:sum(p=>p.cells.filter(c=>c.hunter).length)}
 if(mode!=='v30'){
  for(const key of ['onsets','interrupted','complete'])row[key]=sum(p=>p.imagination[key])
  for(const key of ['tries','scored','error','hold','asleep'])row[key]=I.horizons.map((_,i)=>sum(p=>p.imagination[key][i]))
 }
 return row
}
if(require.main===module){
 if(process.argv[2]){
  const rows=['v30','watch','short','full'].map(mode=>run(process.argv[2],mode))
  for(const k of ['ticks','distress','alive','births','deaths','hunters'])require('node:assert/strict').equal(rows[0][k],rows[1][k])
  console.log(JSON.stringify(rows))
 }else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  Promise.all(seeds.map(async seed=>{
   const rows=JSON.parse((await launch(process.execPath,[__filename,seed])).stdout)
   console.error(seed,rows.map(r=>r.alive))
   return rows
  })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
 }
}
module.exports={create,seeds,run}
