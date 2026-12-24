'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {seeds}=require('./record.cjs')
const {replay}=require('../shared-sparse/run.cjs')
const {labels}=require('../shared-sparse/record.cjs')
const prior=.25,ridge=.04
const methods=['native','bias','stock512','quarter','adaptive','shared']
const blank=()=>Object.fromEntries(methods.map(k=>[k,0]))
// Fit one bounded coefficient per fish and output to previous completed
// forecasts. Ridge corresponds to one prior correction of size 0.20.
function gate(){
 let xy=prior*ridge,xx=ridge
 return {weight:()=>Math.max(0,Math.min(1,xy/xx)),observe:(d,y)=>{xy+=d*y;xx+=d*d}}
}
function predict(fish){
 const state=labels.map(gate),combined=gate(),out=[],wait=[]
 const personal=replay(fish,'bias'),sparse=replay(fish,'stock512')
 for(const f of fish.frames){
  for(let i=wait.length-1;i>=0;i--){
   const {end,channel,d,y}=wait[i]
   if(end>=f.t)continue
   channel.observe(d,y)
   wait.splice(i,1)
  }
  for(const e of f.events){
   const i=out.length
   assert.equal(sparse[i].t,f.t)
   out.push(e.base.map((base,j)=>{
    const k=e.head+j,channel=state[k],stock512=sparse[i].adjusted[j]
    const d=stock512-base,dShare=k===5?sparse[i].shared-base:d
    const mix=channel.weight(),other=k===5?combined.weight():mix
    if(e.y){
     const end=e.end,y=e.y[j]-base
     wait.push({channel,d,y,end})
     if(k===5)wait.push({channel:combined,d:dShare,y,end})
    }
    return {k,mix,values:{native:base,bias:personal[i].adjusted[j],stock512,
     quarter:base+prior*d,adaptive:base+mix*d,shared:base+other*dShare}}
   }))
  }
 }
 return out
}
function evaluate({seed,rows}){
 assert.equal(rows.length,93)
 const heads=labels.map(()=>({loss:blank(),n:0,mix:0}))
 const quiet={n:0,loss:blank()},newDanger={n:0,loss:blank()}
 const discrimination={n:0,pairs:0,wins:blank()}
 for(const fish of rows){
  const forecasts=predict(fish),neg=[],pos=[]
  let index=0
  for(const f of fish.frames)for(const e of f.events){
   const preds=forecasts[index++]
   if(!e.y)continue
   preds.forEach(({k,mix,values},j)=>{
    const y=e.y[j],t=heads[k]
    t.n++;t.mix+=mix
    for(const name of methods)t.loss[name]+=(values[name]-y)**2
    if(k!==0||f.cues[6])return
    const group=y?newDanger:quiet
    group.n++;(y?pos:neg).push(values)
    for(const name of methods)group.loss[name]+=(values[name]-y)**2
   })
  }
  // Every pair contains one new alarm and one quiet window from
  // the same individual. Each eligible grazer gets equal weight.
  if(!pos.length||!neg.length)continue
  const n=pos.length*neg.length
  discrimination.n++;discrimination.pairs+=n
  for(const name of methods){
   let wins=0
   for(const a of pos)for(const b of neg)wins+=a[name]===b[name]?.5:+(a[name]>b[name])
   discrimination.wins[name]+=wins/n
  }
 }
 return {seed,heads,quiet,newDanger,discrimination}
}
if(require.main===module){
 const dir=process.argv[2]
 if(!dir)throw Error('Provide the directory from record.cjs')
 const results=seeds.map(seed=>{
  const data=JSON.parse(fs.readFileSync(path.join(dir,seed+'.json'),'utf8'))
  assert.equal(data.seed,seed)
  return evaluate(data)
 })
 console.log(JSON.stringify(results))
}
module.exports={gate,prior,ridge,methods,predict,evaluate}
