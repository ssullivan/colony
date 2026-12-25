'use strict'
const assert=require('node:assert/strict')
const L=require('./reliability-trial'),V=require('./reliability')
const {paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>i+69241)
const rounds=128
function run(seed,period){
 let h=seed
 const draw=()=>((h=(Math.imul(h,1664525)+1013904223)>>>0)/4294967296)
 const sum={}
 for(let n=0;n<rounds;n++){
  const q=L.lane(),other=L.lane()
  // Hidden boundaries at an unknown phase. Each pigment independently
  // draws a new outcome at a boundary. All learners see the same touches.
  const phase=draw(),epoch=t=>Math.floor(t/period+phase)
  const opposite=period===Infinity?96:Infinity
  const observations=new Map(),foreign=new Map()
  for(let j=0;j<16;j++){
   const k=2+j%2,t=10+42*j,key=k+'/'+epoch(t)
   const value=draw()<.5
   if(!observations.has(key))observations.set(key,value)
   L.touch(q,k,observations.get(key),t)
   const alt=k+'/'+Math.floor(t/opposite+phase)
   if(!foreign.has(alt))foreign.set(alt,value)
   L.touch(other,k,foreign.get(alt),t)
  }
  const age=1100,old=age-160-Math.floor(180*draw()),recent=age-6
  // Condition on two safe experiences. Only the examiner sees
  // whether their chemistry is still the same at decision time.
  L.touch(q,0,false,old);L.touch(q,1,false,recent)
  const truth=[old,recent].map(t=>Number(draw()<.5&&epoch(t)!==epoch(age)))
  const distances=[32,44],side=draw()<.5?1:-1,reverse=draw()<.5
  const m=q.c.anemone.context.reliability,weights=m.weights
  const transplanted=other.c.anemone.context.reliability.weights
  for(const [name,w] of Object.entries({learned:weights,transplanted,fixed:V.prior,slow:[1,0,0],fast:[0,0,1]})){
   m.weights=w
   const {choice,risk}=L.choose(q,age,distances,side,reverse)
   assert(choice===0||choice===1)
   const s=sum[name]??={loss:0,hits:0,range:0,cost:0}
   s.loss+=risk.reduce((a,r,k)=>a+(r-truth[k])**2,0)/2
   s.hits+=truth[choice]
   s.range+=distances[choice]
   s.cost+=distances[choice]+48*truth[choice]
  }
 }
 for(const s of Object.values(sum))for(const k in s)s[k]/=rounds
 return sum
}
const cases={stable:Infinity,occasional:470,frequent:96}
const results=Object.entries(cases).map(([name,period])=>{
 const rows=seeds.map(seed=>run(seed,period))
 console.log(name)
 for(const m of Object.keys(rows[0]))console.log(m,...Object.keys(rows[0][m]).map(k=>
  k+' '+(rows.reduce((a,r)=>a+r[m][k],0)/rows.length).toFixed(4)))
 for(const k of ['loss','hits','range','cost'])console.log(k,'learned minus fixed',
  paired(...['learned','fixed'].map(m=>rows.map(r=>r[m][k]))))
 return {name,rows}
})
if(process.argv.includes('--save'))require('node:fs').writeFileSync('reliability-study.json',JSON.stringify(results)+'\n')
else assert.deepEqual(results,require('./reliability-study.json'))
