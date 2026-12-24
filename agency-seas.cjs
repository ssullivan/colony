'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const Q=require('./agency'),K=require('./shell-school'),{run}=require('./nest-study.cjs')
const seeds=Array.from({length:12},(_,i)=>'first-grip-'+i)
const founder=k=>Q.pack(K.train(56321,32,k==='mixed'))
const modes=['fresh','school','mixed']
function report(dir){
 const data=dir?Object.fromEntries(modes.map(k=>[k,seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'-'+k+'.json')))])):require('./agency-results.json')
 const {paired}=require('./silver-report.cjs')
 for(const k of modes){
  const rows=data[k]
  assert.equal(rows.length,12)
  for(const [i,r] of rows.entries()){
   assert.equal(r.seed,seeds[i]);assert.equal(r.mode,'agency')
   assert.equal(r.basins.length,3)
   assert(r.error.length===3&&r.error.every(e=>e>=0&&e<1e-5))
   for(const [j,b] of r.basins.entries()){
    const a=b.policy,ref=data.fresh[i].basins[j]
    assert.equal(a.type,ref.policy.type)
    assert.equal(b.need,ref.need)
    assert.deepEqual(a.founder,k==='fresh'?null:founder(k))
    assert.equal(b.placed,a.trials+a.choices)
    assert.equal(b.placed,b.attempts+a.waits)
    assert.equal(b.finished,a.heldWith+a.heldWithout)
    assert(a.changed<=a.choices&&a.heldWith<=b.attempts&&a.heldWithout<=a.waits)
   }
  }
  console.log(k,Object.fromEntries(['placed','attempts','trials','choices','changed','finished','alive','adults'].map(h=>[h,measure(rows,h).reduce((a,b)=>a+b,0)])),Math.max(...rows.flatMap(r=>r.error)))
 }
 function measure(rows,h){return rows.map(r=>r[h]??r.basins.reduce((a,b)=>a+(b[h]??b.policy[h]),0))}
 for(const k of modes.slice(1))for(const key of ['finished','alive','adults'])
  console.log(k+' minus fresh',key,paired(measure(data[k],key),measure(data.fresh,key)))
 if(dir)fs.writeFileSync('agency-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module){
 const [cmd,i,k]=process.argv.slice(2)
 if(cmd==='--one'){
  assert(seeds[i]&&modes.includes(k))
  console.log(JSON.stringify(run(seeds[i],'agency',true,k==='fresh'?null:founder(k))))
 }else report(cmd)
}
