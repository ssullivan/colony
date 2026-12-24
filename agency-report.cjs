'use strict'
const assert=require('node:assert/strict'),Q=require('./agency'),K=require('./shell-school')
function exam(){
 const sizes=Array.from({length:17},(_,n)=>({n,exact:0,crowded:0,minnow:0,ring:0,area:0,error:0,pair:0}))
 const causes=Object.fromEntries(Q.types.map(t=>[t,{press:0,wait:0,wouldPress:0,naive:0}]))
 for(let i=0;i<64;i++){
  const seed=Math.imul(i+1,0x49621a3)>>>0
  const m=K.train(seed)
  for(const r of sizes){
   const {n}=r,key=seed^Math.imul(n+7,0x89fe39)
   const a=K.scene(key,n),value=Q.estimate(m,a)
   r.exact+=+(Math.round(value)===n)
   r.error+=Math.abs(value-n)
   r.crowded+=+(Math.round(Q.estimate(m,K.scene(key,n,'crowd')))===n)
   for(const kind of ['minnow','ring'])r[kind]+=+(Math.round(Q.estimate(m,K.scene(key,n,kind)))===n)
   r.area+=+(Math.round(a.reduce((s,x)=>s+x,0)/m.area)===n)
   if(n>0&&n<16){
    const [left,right]=K.match(key,n)
    assert.equal(left.reduce((s,x)=>s+x,0),right.reduce((s,x)=>s+x,0))
    const reverse=!!(i%2)
    const [a,b]=reverse?[right,left]:[left,right]
    const d=Q.estimate(m,b)-Q.estimate(m,a)
    r.pair+=+(reverse?d<0:d>0)
   }
  }
  for(const type of Q.types){
   const {q}=K.interventions(seed,type,32),r=causes[type]
   r.press+=q.press[1];r.wait+=q.wait[1]
   r.wouldPress+=+Q.decide(q,false).press
   r.naive+=+(Q.rate(q.press)>.5)
  }
 }
 console.table(sizes)
 console.log('Exact, crowded, minnows, rings, area, larger chosen',...['exact','crowded','minnow','ring','area','pair'].map(k=>sizes.reduce((s,r)=>s+r[k],0)))
 console.table(causes)
 // Fresh seeds after exploring the original 64. Each comparison sees
 // the same held-out image and gets an equal budget of 32 lessons.
 const transfer=['spread','fish','pebble','minnow','star','mix','ring','crowd'].map(kind=>{
  const record={kind,shell:0,mixed:0,images:0}
  for(let i=0;i<128;i++){
   const seed=Math.imul(i+501,0x49621a3)>>>0
   const shell=K.train(seed),mixed=K.train(seed,32,true)
   for(let n=1;n<=16;n++){
    const a=K.scene(seed^Math.imul(n+7,0x89fe39),n,kind)
    record.images++
    record.shell+=+(Math.round(Q.estimate(shell,a))===n)
    record.mixed+=+(Math.round(Q.estimate(mixed,a))===n)
   }
  }
  return record
 })
 console.table(transfer)
 const reversal=[]
 for(const change of [false,true]){
  const runs=Array.from({length:128},(_,i)=>K.switching(Math.imul(i+1,0x49621a3)>>>0,change))
  for(const policy of ['lifetime','recent','adaptive']){
   let correct=0,loss=0
   for(const {rows,split} of runs)for(const row of rows.slice(split,split+12)){
    correct+=+((row[policy]>.1)===row.spring)
    loss+=row[policy+'Loss']
   }
   reversal.push({change,policy,correct,total:128*12,brier:loss/(128*12)})
  }
 }
 console.table(reversal)
 return {sizes,causes,reversal,transfer}
}
if(require.main===module)exam()
module.exports={exam}
