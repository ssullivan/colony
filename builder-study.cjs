'use strict'
const {run}=require('./nest-study.cjs'),assert=require('node:assert/strict'),fs=require('node:fs')
const {paired}=require('./silver-report.cjs')
const modes=['builder','blind','pilot'],seeds=Array.from({length:12},(_,i)=>'fronds-'+i)
function report(dir){
 const data=dir?Object.fromEntries(modes.map(m=>[m,seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'-'+m+'.json')))])):require('./builder-results.json')
 const measure=(mode,k)=>data[mode].map(r=>r[k]??r.basins.reduce((n,b)=>n+(b[k]??b.kelp[k]),0))
 const keys=['calls','searches','seenAgain','empty','lifts','placed','attempts','finished','alive','adults']
 for(const m of modes){
  assert.equal(data[m].length,12)
  for(const [i,r] of data[m].entries()){
   assert.equal(r.mode,m);assert.equal(r.seed,seeds[i])
   assert.equal(r.basins.length,3)
   assert.equal(r.error.length,3);assert(r.error.every(v=>v>=0&&v<1e-5))
   for(const [j,b] of r.basins.entries()){
    const ref=data.builder[i].basins[j]
    assert.equal(b.need,ref.need);assert.equal(b.sites,ref.sites)
    assert.equal(b.placed,b.attempts+b.skips)
    assert.equal(b.lifts,b.drops+b.carried)
    if(m!=='builder')assert.equal(b.kelp.searches+b.kelp.seenAgain,0)
    assert(b.kelp.seenAgain<=b.kelp.searches)
    if(m!=='pilot')assert(b.kelp.calls>0)
   }
  }
  console.log(m,Object.fromEntries(keys.map(k=>[k,measure(m,k).reduce((a,b)=>a+b,0)])))
  if(m!=='builder')for(const k of keys.slice(4))console.log('builder minus '+m,k,paired(measure('builder',k),measure(m,k)))
 }
 if(dir)fs.writeFileSync('builder-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module){
 const [cmd,i,m]=process.argv.slice(2)
 if(cmd==='--one'){
  assert(seeds[i]&&modes.includes(m))
  console.log(JSON.stringify(run(seeds[i],m,true)))
 }else report(cmd)
}
