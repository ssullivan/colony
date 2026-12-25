'use strict'
// Is the learner only buying speed? Repeat the held-out approaches with
// twice the time. A fixed policy gets a new search at each time budget.
const fs=require('node:fs'),assert=require('node:assert/strict'),{paired}=require('./silver-report.cjs')
const T=require('./grazing-trial'),G=require('./grazing')
const data=require('./grazing-study.json')
const tests=[
 {z:68,radius:45,y:-6,offset:2,surge:0},
 {z:88,radius:72,y:8,offset:-3,surge:0},
 {z:67,radius:64,y:7,offset:-4,surge:-.14},
 {z:85,radius:41,y:-7,offset:4,surge:.14}
]
const windows=[48,72,144]
function run(){
 const drives=Array.from({length:33},(_,i)=>.12+i*.01)
 const table=windows.map(stop=>drives.map(drive=>({drive,ticks:0,bites:0})))
 for(let j=0;j<12;j++){
  const p=T.pool('reef-calibration-'+j)
  for(const [k,drive] of drives.entries())for(const c of p.cells)for(const test of tests){
   const q=T.swim(p,c,G.goal/drive,'learn',{...test,stop:144})
   windows.forEach((stop,i)=>{
    const row=table[i][k]
    if(q.tick<=stop)row.bites+=q.bite
    row.ticks+=Math.min(q.tick,stop)
   })
  }
 }
 const calibration=table.map(rows=>rows.sort((a,b)=>b.bites-a.bites||a.ticks-b.ticks)[0])
 assert.deepEqual(calibration[1],require('./grazing-calibration.json')[0])
 const rows=data.map(({seed,pupils})=>{
  const p=T.pool(seed),scores=windows.map(stop=>({stop,own:0,tuned:0,total:0}))
  for(const [j,m] of pupils.entries())for(const [k,test] of tests.entries()){
   const q=T.swim(p,p.cells[j],m.gain,'learn',{...test,stop:144})
   for(const [i,row] of scores.entries()){
    row.total++
    const fixed=T.swim(p,p.cells[j],G.goal/calibration[i].drive,'learn',{...test,stop:row.stop})
    row.own+=q.tick<=row.stop?q.bite:0
    row.tuned+=fixed.bite
    if(i===1){
     assert.equal(m.scores.own[k][0],q.tick<=72?q.bite:0)
     assert.equal(m.scores.tuned[k][0],fixed.bite)
    }
   }
  }
  return {seed,scores}
 })
 return {calibration,rows}
}
const build=process.argv.includes('--run')
const {calibration,rows}=build?run():require('./grazing-deadline.json')
assert.equal(rows.length,12)
windows.forEach((stop,i)=>{
 const a=rows.map(r=>r.scores[i].own/32),b=rows.map(r=>r.scores[i].tuned/32)
 console.log(stop,calibration[i],a.reduce((x,y)=>x+y,0)/12,b.reduce((x,y)=>x+y,0)/12,paired(a,b))
})
if(build)fs.writeFileSync('grazing-deadline.json',JSON.stringify({calibration,rows},null,1)+'\n')
