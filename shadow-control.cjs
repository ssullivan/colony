'use strict'
const T=require('./shadow-trial'),F=require('./markings'),assert=require('node:assert/strict')
const {seeds}=require('./shadows-study.cjs'),{sea}=require('./inquiry-study.cjs')
function run(){
 let state=33351
 const next=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)>>>8
 const results=[]
 for(const seed of seeds){
  const fish=sea(seed,'tap').basins.flatMap(p=>p.cells).filter(c=>!c.hunter)
  for(const fixed of [true,false]){
   const row={seed,fixed,n:0,same:0,separate:0,backward:0,robust:0,swapped:0,bothWays:0,erased:0,fast:0,
    groups:Array.from({length:6},()=>({n:0,overlap:0,errors:0,lateErrors:0}))}
   for(const c of fish){
    // Draw once per pupil. Retain lookalikes and exact pattern collisions.
    const patterns=fixed?[2,3]:[next(),next()]
    const [a,b]=T.compare(c,{patterns}),[u,v]=T.compare(c,{patterns,swap:true})
    const [left,right]=T.compare(c,{patterns,erase:true})
    const [late,early]=T.compare(c,{patterns,backward:true})
    const backward=late.dodge&&!early.dodge
    const fast=T.compare(c,{patterns,growth:2})
    const shared=a.image.spots.filter((k,i)=>k===b.image.spots[i]).length
    const group=row.groups[shared]
    group.n++;group.overlap+=a.code.filter(i=>b.code.includes(i)).length
    assert.equal(a.motion,b.motion)
    assert.equal(left.risk,right.risk)
    const correct=a.dodge&&!b.dodge,swapped=!u.dodge&&v.dodge
    row.n++;row.separate+=+correct;row.swapped+=+swapped;row.bothWays+=+(correct&&swapped)
    row.same+=+(F.pattern(patterns[0])===F.pattern(patterns[1]))
    row.erased+=+(left.dodge!==right.dodge)
    row.fast+=+fast.every(x=>x.dodge)
    group.errors+=+!correct;group.lateErrors+=+!backward
    row.backward+=+backward;row.robust+=+(correct&&backward)
   }
   results.push(row)
  }
 }
 return results
}
console.log(JSON.stringify(run()))
