'use strict'

// Exploratory follow-up on the same decisions. Change the source for
// one bout only, then measure later survival regardless of interruption.
const assert=require('node:assert/strict')
const {create}=require('./passage-study.cjs'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),Trial=require('./judgment-trial')
const samples=require('./judgment-results.json').filter(r=>r.policy==='utility')
function run({seed,forks}){
 const w=J.enable(U.enable(create(seed,true)))
 return forks.map(({t,id,branches})=>{
  while(w.basins[0].t<t)T.advance(w)
  const outcomes=branches.map((expected,i)=>{
   const trial=Trial.begin(w,id,i,Trial.horizon)
   while(trial.step()){}
   const r=trial.result(),end=r.path.at(-1)
   assert.equal(r.reward??r.status,expected)
   return r.died?{died:r.died}:{hunger:end.hunger,distress:end.distress,basin:end.i,x:end.x,y:end.y,z:end.z}
  })
  return {seed,t,id,outcomes}
 })
}
if(process.argv[2])console.log(JSON.stringify(run(samples.find(r=>r.seed===process.argv[2]))))
else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(samples.map(async ({seed})=>{
  const data=await launch(process.execPath,[__filename,seed])
  console.error(seed)
  return JSON.parse(data.stdout)
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
