'use strict'

const {create}=require('./passage-study.cjs'),P=require('./pond'),T=require('./passage')
const J=require('./judgment'),U=require('./undertow'),Trial=require('./judgment-trial')
const seeds=['eelgrass','prawn','littoral','dune','salt','skerry','current','islet','plume','wrack','breakwater','oyster']
function fork(w){
 // Take the lowest ID at a real choice boundary after at least two bouts.
 const eligible=w.basins.flatMap(p=>p.cells.filter(c=>c.review.completed>=2&&!c.temporal.asleep&&!c.review.active))
 const c=eligible.sort((a,b)=>a.id-b.id)[0]
 if(!c)return
 const p=Trial.find(w,c.id).p
 const a=P.decide(p,c)
 if(a.integration.next.asleep)return
 const {arm,odds}=a.shear.choice
 const branches=J.modes.map((_,i)=>{
  const trial=Trial.begin(w,c.id,i)
  while(trial.step()){}
  const {status,reward}=trial.result()
  return status==='complete'?reward:status
 })
 return {t:p.t,id:c.id,arm,odds,branches}
}
function run(seed,policy){
 const w=J.enable(U.enable(create(seed,true)),policy)
 const forks=[]
 let exposure=0,probeAt=300,strain=0
 for(let t=0;t<3000;t++){
  if(policy==='utility'&&t>=probeAt&&t<probeAt+100){
   const sample=fork(w)
   if(sample)forks.push(sample)
   if(sample||t+1===probeAt+100)probeAt+=500
  }
  for(const p of w.basins){
   exposure+=p.cells.length
   for(const c of p.cells)if(c.body.distress>.35)strain++
  }
  T.advance(w)
 }
 const sum=f=>w.basins.reduce((n,p)=>n+f(p),0)
 const counts=key=>J.modes.map((_,i)=>sum(p=>p.judgment[key][i]))
 return {seed,policy,alive:sum(p=>p.cells.length),births:sum(p=>p.births-54),exposure,strain,
  starts:counts('starts'),completed:counts('done'),reward:counts('reward'),...(forks.length?{forks}:{})}
}
if(process.argv[2]){
 console.log(JSON.stringify(Object.keys(J.policies).map(mode=>run(process.argv[2],mode))))
}else{
 const launch=require('node:util').promisify(require('node:child_process').execFile)
 Promise.all(seeds.map(async seed=>{
  const result=await launch(process.execPath,[__filename,seed])
  const rows=JSON.parse(result.stdout)
  console.error(seed,rows.map(r=>r.alive))
  return rows
 })).then(rows=>console.log(JSON.stringify(rows.flat(),null,2)))
}
