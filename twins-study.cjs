'use strict'
const assert=require('node:assert/strict'),T=require('./twins'),P=require('./pain'),G=require('./pursuit')
const {habitat}=require('./reach.cjs')
const seeds=Array.from({length:12},(_,i)=>'pair-'+i)
function run(seed){
 const w=G.enable(P.enable(habitat(seed)),'blend')
 const rows=[]
 for(let i=0;i<8;i++){
  const p=w.basins[i%3],fish=p.cells.filter(c=>!c.hunter)[i]
  const side=i%2?1:-1,first=(i>>1)&1
  const before=JSON.stringify(fish)
  const results=T.compare(p,fish,{side,first})
  assert(results.episodes.every(n=>n>0))
  assert.equal(JSON.stringify(fish),before)
  const r={id:fish.id,side,first}
  for(const [k,v] of Object.entries(results.rows)){
   const [paired,neutral,reverse]=v.map(pair=>pair.map(a=>-side*a.turn))
   const a=paired[0]-neutral[0],b=paired[1]-neutral[1]
   const counter=(reverse[1]-neutral[1])-(reverse[0]-neutral[0])
   r[k]={a,b,effect:a-b,counter}
  }
  rows.push(r)
 }
 return {seed,rows}
}
if(require.main===module)console.log(JSON.stringify(seeds.map(run)))
module.exports={run,seeds}
