'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {seeds,modes}=require('./ambush-study.cjs')
const tankSeeds=require('./century-study.cjs').seeds
const load=name=>JSON.parse(fs.readFileSync(process.argv[2]+'/'+name+'.json','utf8'))
const lamps=load('lamps')
assert(lamps.slice(1).every(r=>r.energy===lamps[1].energy&&r.trials===144))
const summary={},tanks=[],oceans=[]
const ids=r=>r.rows.map(h=>h.id)
function paired(kind,mode,seed,rows){
 const r=load([kind,mode,seed].join('-'))
 assert(r.mode===mode&&r.seed===seed&&r.rows.length===2)
 const prev=rows.find(v=>v.seed===seed)
 if(prev){
  assert.deepEqual(ids(prev),ids(r))
  assert.equal(prev.opening,r.opening)
 }
 rows.push(r)
 return r
}
for(const mode of modes){
 const stats=summary[mode]={tankCaught:0,tankTrials:0,alive:0,meals:[0,0,0,0],net:0,drawn:0,avoided:0,
  lessons:0,changes:0,gut:0,anglersEatingSilvers:0,seasWithSilverCatch:0}
 for(const seed of tankSeeds){
  const r=paired('tank',mode,seed,tanks)
  stats.tankTrials+=r.trials
  for(const h of r.rows)stats.tankCaught+=h.caught
 }
 for(const seed of seeds){
  const r=paired('sea',mode,seed,oceans)
  assert(r.error<1e-5&&r.ticks===900)
  stats.drawn+=r.drawn;stats.avoided+=r.avoided;stats.lessons+=r.silverLessons
  stats.seasWithSilverCatch+=+r.rows.some(h=>h.meals[2]>0)
  for(const h of r.rows){
   if(mode==='fixed')assert.equal(h.updates,0)
   stats.alive+=+h.alive;stats.net+=h.net;stats.anglersEatingSilvers+=+(h.meals[2]>0)
   stats.changes+=h.changes||0;stats.gut+=h.gut
   h.meals.forEach((n,i)=>stats.meals[i]+=n)
  }
 }
 stats.net=+stats.net.toFixed(3)
}
console.log(JSON.stringify({prey:['copepod','mysid','silver','grazer'],actions:require('./ambush').names,
 summary,lamps,tanks,oceans},null,1))
