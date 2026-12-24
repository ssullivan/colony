'use strict'
// Exact arrival labels on fixed, ordinary v32 paths. Do not let a
// counterfactual refusal change what later comes within reach.
const assert=require('node:assert/strict')
const T=require('./passage'),I=require('./imagination'),D=require('./digestion')
const H=require('./habitat')
const {create}=require('./foresight-study.cjs')
const {seeds,duration,weather,projection,energy,travel,founders}=require('./oracle-sea.cjs')
const wrap=(d,w)=>d>w/2?d-w:d< -w/2?d+w:d
const columns=['id','basin','tick','age','kind','first','now','eta','projected','arrival']
function run(seed){
 const w=create(seed,'replay'),cohort=founders(w)
 const clock=weather(w),forecast=projection(clock),memory=new WeakMap(),bites=[]
 const plan=I.plan,swallow=D.swallow
 const pending=new WeakMap()
 I.plan=(p,c,a)=>{
  plan(p,c,a)
  if(c.hunter||a.integration.next.asleep)return
  if(!memory.has(c))memory.set(c,new WeakMap())
  const entries=memory.get(c)
  for(const f of p.food){
   if(entries.has(f))continue
   const x=wrap(f.x-c.x,960),y=wrap(f.y-c.y,720),z=f.z-c.z,d=x*x+y*y+z*z
   if(d>=a.range*a.range||H.blocked(c,x,y,x*x+y*y,z))continue
   const eta=d<256?0:travel(c,x,y,z)
   entries.set(f,{t:p.t,v:energy(f),eta,projected:forecast(p,f,eta),copy:{...f}})
  }
  if(a.meal>=0)pending.set(a,p.food[a.meal])
 }
 D.swallow=(p,c,a,k,v)=>{
  if(!c.hunter){
   const f=pending.get(a),old=memory.get(c).get(f)
   assert(old&&energy(f)===v)
   // Retrospectively give the predictor the actual time of contact
   // and verify that the cloned chemical trajectory is exact.
   const actual=forecast(clock[old.t][p.basin.i],old.copy,p.t-old.t)
   assert(Math.abs(actual-v)<1e-8)
   bites.push([c.id,p.basin.i,p.t,c.age,k,old.t,old.v,old.eta,old.projected,v])
  }
  swallow(p,c,a,k,v)
 }
 try{
  for(let t=1;t<=duration;t++)T.advance(w)
 }finally{I.plan=plan;D.swallow=swallow}
 return {seed,founders:cohort.map(c=>[c.id,c.e]),bites}
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  const output=[]
  let cursor=0
  async function worker(){
   while(cursor<seeds.length){
    const i=cursor++
    const file=await launch(process.execPath,[__filename,seeds[i]])
    output[i]=JSON.parse(file.stdout)
    console.error(output[i].seed,output[i].bites.length)
   }
  }
  Promise.all(Array.from({length:3},worker)).then(()=>console.log(JSON.stringify({columns,output})))
 }
}
module.exports={columns,run}
