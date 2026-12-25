'use strict'
const T=require('./nudge-trial'),U=require('./nudge'),w=require('./push-weights')
const assert=require('node:assert/strict'),{rng}=require('./credit-train.cjs')
function transfer(){
 const rand=rng(70592733),m=U.hatch(0)
 m.w[1]=w.slice()
 const rows=[]
 for(const obstacle of [false,true]){
  const record=()=>({tries:0,hits:0,falls:0})
  const informed=record(),shuffled=record()
  let shots=0,possible=0
  for(const stone of [false,true])for(const d of [30,34,38])for(const effort of [.15,.45,.75,.95]){
   const cases=Array.from({length:72},(_,i)=>{
    const r=T.run(stone,5*i-177.5,effort,obstacle,true,d)
    shots++;possible+=+!!r.arrived
    return {p:U.probability(m,U.cue(r.angle,stone,d)),hit:+!!r.arrived,fall:+!!r.falls}
   })
   // Average 64 shuffled assignments within material, distance, effort
   // and obstacle condition. The expected push budget stays identical.
   const rates=cases.map(r=>r.p)
   function score(row,scale){
    for(const [i,v] of cases.entries()){
     row.tries+=scale*rates[i]
     row.hits+=scale*v.hit*rates[i]
     row.falls+=scale*v.fall*rates[i]
    }
   }
   score(informed,1)
   for(let j=0;j<64;j++){
    for(let k=rates.length-1;k>0;k--){
     const i=Math.floor(rand()*(k+1))
     ;[rates[k],rates[i]]=[rates[i],rates[k]]
    }
    score(shuffled,1/64)
   }
  }
  assert(Math.abs(informed.tries-shuffled.tries)<1e-7)
  for(const [mode,v] of Object.entries({informed,shuffled})){
   rows.push({obstacle,mode,shots,possible,pushes:v.tries,arrivals:v.hits,falls:v.falls,hitRate:v.hits/v.tries})
  }
 }
 console.table(rows)
 return rows
}
if(require.main===module)transfer()
module.exports={transfer}
