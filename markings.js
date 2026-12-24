'use strict'

// Five visible scales, four pigments each. The texture is deterministic,
// but unrelated fish can look alike. No lookup by ID reaches the learner.
const Markings=(()=>{
 const modes={faces:'Recognize markings',pooled:'Pool all neighbors',record:'Record only'}
 const colors=[[1,.59,.27],[.16,.94,.9],[.99,.95,.61],[.87,.43,.94]]
 const names=['Amber','Aqua','Cream','Lilac']
 const windowTicks=180,limit=8,prior=.75
 function pattern(id){
  let n=Math.imul(id^0x1d62a7b5,0x7feb352d)
  n=Math.imul(n^(n>>>16),0x846ca68b)
  return (n^(n>>>16))&1023
 }
 const pigment=(mark,i)=>(mark>>>(2*i))&3
 function memory(){
  return {ratings:[],pending:[null,null,null,null],pool:{n:0,hits:0},seen:0,known:0,
   changed:0,matched:0,loss:0,baseline:0,pooled:0,last:null}
 }
 function estimate(row,age,half){
  if(!row?.n)return prior
  const decay=2**(-(age-row.at)/half)
  return (prior+decay*row.hits)/(1+decay*row.n)
 }
 function opinion(m,mark,age,half){
  const row=m?.ratings.find(o=>o.mark===mark)
  const pooled=estimate(m?.pool,age,half)
  return {known:!!row,personal:estimate(row,age,half),pooled}
 }
 function weight(trust,attention){
  return 1+attention*(Math.min(1.4,(trust/prior)**2)-1)
 }
 // An observation is a prediction about the observer's own future touch.
 // Scoring waits for a real, unmasked touch. Repeated sightings of the
 // same color replace the old prediction and cannot multiply its credit.
 function watch(ctx,mode,mark,k,bent,age,genes){
  const m=ctx.sources??=memory()
  const r=opinion(m,mark,age,genes.half)
  const trust=mode==='faces'?r.personal:mode==='pooled'?r.pooled:prior
  const gain=weight(trust,genes.attention)
  m.pending[k]={mark,bent,age,...r}
  m.seen++
  if(r.known)m.known++
  if(gain!==1)m.changed++
  m.last={mark,k,bent,age,trust,gain}
  return gain
 }
 function check(ctx,k,pulse,age){
  const m=ctx.sources,r=m?.pending[k]
  if(!r)return
  m.pending[k]=null
  if(age<=r.age||age-r.age>windowTicks)return
  const hit=Number(r.bent===(pulse>.15))
  const i=m.ratings.findIndex(row=>row.mark===r.mark)
  const row=i<0?{mark:r.mark,n:0,hits:0}:m.ratings.splice(i,1)[0]
  for(const o of [row,m.pool]){o.n++;o.hits+=hit;o.at=age}
  m.ratings.unshift(row)
  if(m.ratings.length>limit)m.ratings.pop()
  if(r.known){
   m.matched++
   m.loss+=(r.personal-hit)**2
   m.baseline+=(prior-hit)**2
   m.pooled+=(r.pooled-hit)**2
  }
 }
 return {modes,colors,names,windowTicks,limit,prior,pattern,pigment,memory,estimate,opinion,weight,watch,check}
})()
if(typeof module!=='undefined')module.exports=Markings
