'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {seeds,modes}=require('./reward-study.cjs'),{paired}=require('./silver-report.cjs')
const C=require('./credit'),Lab=require('./brace-lab')
const sum=a=>a.reduce((n,v)=>n+v,0)
function exam(){
 const results=[]
 for(const mode of ['fixed','reward','guided','explore','myopic']){
  const row={mode,pressAt2:0,pressAt3:0,pressAt4:0,attempts:0,held:0}
  for(let i=1;i<=128;i++)for(const need of [2,3,4]){
   const {m,episodes}=Lab.practice(i,need,8,mode)
   const test=Lab.exam(m.w)
   row['pressAt'+need]+=+(test.first===need)
   row.held+=sum(episodes.map(e=>+e.at(-1).held))
   row.attempts+=sum(episodes.flat().map(r=>+r.press))
  }
  results.push(row)
 }
 console.table(results)
 return results
}
function report(dir){
 const data=dir?Object.fromEntries(modes.map(mode=>[mode,seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'-'+mode+'.json')))])):require('./reward-results.json')
 const keys=['early','ready','miss','wait']
 const measure=(mode,k)=>data[mode].map(r=>{
  if(k==='score')return sum(r.basins.map(b=>b.finished-C.effort*b.attempts))
  if(keys.includes(k))return r.choices.first[k]+r.choices.later[k]
  return r[k]??sum(r.basins.map(b=>b[k]??b.motion?.[k]??0))
 })
 const totals=[]
 for(const mode of modes){
  const rows=data[mode]
  assert.equal(rows.length,seeds.length)
  for(const [i,r] of rows.entries()){
   assert.equal(r.mode,mode);assert.equal(r.seed,seeds[i]);assert.equal(r.basins.length,3)
   assert.equal(r.error.length,3);assert(r.error.every(v=>v>=0&&v<1e-5))
   for(const [j,b] of r.basins.entries()){
    const ref=data.builder[i].basins[j]
    assert.equal(b.need,ref.need);assert.equal(b.sites,ref.sites)
    assert.equal(b.placed,b.attempts+b.skips)
    assert.equal(b.lifts,b.drops+b.carried)
    assert(b.attempts>=b.finished)
    if(b.learning){
     const a=b.learning
     assert.equal(b.attempts,a.press);assert.equal(b.skips,a.wait)
     assert(a.changed<=b.placed)
     if(mode==='fixed')assert.equal(a.changed+a.updates,0)
    }
    if(mode==='nudge'||mode==='practised'){
     const a=b.motion
     assert(a.observed+a.missed<=a.pushes)
    }
   }
   const first=r.choices.first,later=r.choices.later
   assert.equal(sum(Object.values(first)),r.builders)
   for(const k of keys)assert.equal(first[k]+later[k],sum(r.byNeed.map(v=>v[k])))
   for(const n of [2,3,4]){
    const at=r.byNeed[n-2],basins=r.basins.filter(b=>b.need===n)
    assert.equal(at.early+at.ready,sum(basins.map(b=>b.attempts)))
    assert.equal(at.ready,sum(basins.map(b=>b.finished)))
    assert.equal(at.miss+at.wait,sum(basins.map(b=>b.skips)))
   }
   assert.equal(r.changes,sum(r.basins.map(b=>b.learning?.changed??0)))
  }
  totals.push({mode,...Object.fromEntries(['placed','attempts','early','miss','changes','finished','score','alive','adults'].map(k=>[k,+sum(measure(mode,k)).toFixed(3)]))})
 }
 console.table(totals)
 console.log('Two-piece shelves',modes.map(m=>[m,sum(data[m].map(r=>r.byNeed[0].ready))]))
 for(const mode of ['nudge','practised'])console.log(mode,Object.fromEntries(['pushes','impacts','arrived','falls','observed','missed'].map(k=>[k,sum(measure(mode,k))])))
 for(const [a,b] of [['threshold','builder'],['threshold','pilot'],['reward','builder'],['reward','fixed'],['reward','myopic'],['explore','reward'],['nudge','reward'],['practised','nudge'],['practised','reward']]){
  console.log(a+' minus '+b,Object.fromEntries(['finished','attempts','score','alive','adults'].map(k=>[k,paired(measure(a,k),measure(b,k))])))
 }
 if(dir)fs.writeFileSync('reward-results.json',JSON.stringify(data)+'\n')
 return data
}
if(require.main===module){
 if(process.argv[2]==='--exam')exam()
 else report(process.argv[2])
}
module.exports={exam,report}
