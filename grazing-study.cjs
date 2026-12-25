'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),{paired}=require('./silver-report.cjs')
const T=require('./grazing-trial'),G=require('./grazing')
const modes=['own','one','erased','swap','fixed','pooled','tuned','direct']
const seeds=Array.from({length:12},(_,i)=>'reef-school-'+i)
const tests=[
 {z:68,radius:45,y:-6,offset:2,surge:0},
 {z:88,radius:72,y:8,offset:-3,surge:0},
 {z:67,radius:64,y:7,offset:-4,surge:-.14},
 {z:85,radius:41,y:-7,offset:4,surge:.14}
]
// Give the constant policy a separate training set with the same
// distribution of test conditions. Break ties by shortest average time.
function tune(){
 const rows=Array.from({length:33},(_,i)=>({drive:.12+i*.01,bites:0,ticks:0}))
 for(let j=0;j<12;j++){
  const p=T.pool('reef-calibration-'+j)
  for(const row of rows)for(const c of p.cells)for(const test of tests){
   const q=T.swim(p,c,G.goal/row.drive,'learn',test)
   row.bites+=q.bite;row.ticks+=q.tick
  }
 }
 rows.sort((a,b)=>b.bites-a.bites||a.ticks-b.ticks)
 fs.writeFileSync('grazing-calibration.json',JSON.stringify(rows)+'\n')
 return rows
}
const calibration=process.argv.includes('--run')?tune():require('./grazing-calibration.json')
const tuned=calibration[0]
console.log('Tuned',tuned)
function run(seed){
 const p=T.pool(seed)
 const pupils=p.cells.map(c=>{
  let gain=G.prior,one
  const training=[]
  for(let i=0;i<4;i++){
   const q=T.swim(p,c,gain,'learn',{train:true})
   gain=q.gain
   if(!i)one=gain
   training.push(q)
  }
  return {id:c.id,gene:c.g[0],gain,one,training}
 })
 const mean=pupils.reduce((a,m)=>a+G.command(m.gain),0)/p.cells.length
 for(const [i,m] of pupils.entries()){
  const gains={own:m.gain,one:m.one,erased:G.prior,swap:pupils[(i+1)%pupils.length].gain,
   fixed:G.prior,tuned:G.goal/tuned.drive,pooled:G.goal/mean,direct:G.prior}
  m.scores={}
  for(const mode of modes){
   const policy=mode==='fixed'?'slow':mode==='direct'?'direct':'learn'
   m.scores[mode]=tests.map(test=>{
    const {tick,bite,pain,hit,scattered,gain}=T.swim(p,p.cells[i],gains[mode],policy,test)
    assert.equal(gain,gains[mode])
    return [bite,scattered,tick,pain,hit]
   })
  }
 }
 return {seed,pupils}
}
const build=process.argv.includes('--run')
const data=build?seeds.map(run):require('./grazing-study.json')
assert.equal(data.length,12)
for(const [i,r] of data.entries()){
 assert.equal(r.seed,seeds[i]);assert.equal(r.pupils.length,8)
 for(const m of r.pupils){
  assert.equal(m.training.length,4)
  for(const mode of modes){
   assert.equal(m.scores[mode].length,4)
   for(const [bite,scattered,tick,pain,hit] of m.scores[mode])assert(bite+scattered<=hit&&tick>0&&tick<=72&&pain>=0&&pain<=1)
  }
 }
}
for(const [j,key] of ['bites','scattered','ticks','snout pain','hits'].entries()){
 const means=modes.map(mode=>data.map(r=>r.pupils.flatMap(m=>m.scores[mode]).reduce((n,t)=>n+t[j],0)/32))
 console.log(key)
 for(const [i,mode] of modes.entries())console.log(mode,+(means[i].reduce((a,b)=>a+b,0)/12).toFixed(4),paired(means[0],means[i]))
}
if(build)fs.writeFileSync('grazing-study.json',JSON.stringify(data)+'\n')
