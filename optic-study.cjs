'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const L=require('./optic-lane'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'glass-current-'+i)
const factors=[.65,1.35]
const mean=xs=>xs.reduce((v,x)=>v+x,0)/xs.length
function study(){
 return seeds.map(seed=>{
  const p=L.lane(seed)
  return {seed,rows:factors.map(factor=>({factor,copies:p.cells.map((c,i)=>{
   const t=L.test(p,i,factor)
   for(const k of L.modes)assert.deepEqual(t[k].slice(0,L.start),t.learn.slice(0,L.start))
   assert.deepEqual(t.dark.map(r=>r.travel),t.freeze.map(r=>r.travel))
   return Object.fromEntries(L.modes.map(k=>[k,L.score(t[k])]))
  })}))}
 })
}
function report(data){
 assert.equal(data.length,12)
 for(const [i,sea] of data.entries()){
  assert.equal(sea.seed,seeds[i]);assert.equal(sea.rows.length,2)
  for(const [j,r] of sea.rows.entries()){
   assert.equal(r.factor,factors[j]);assert.equal(r.copies.length,8)
   for(const row of r.copies){
    assert.deepEqual(row.dark,row.freeze)
    for(const k of L.modes){
     assert.equal(row[k].base,row.learn.base)
     assert(row[k].effort>=0&&row[k].effort<=1)
     assert.equal(row[k].error,Math.abs(row[k].late-1))
     assert(Object.values(row[k]).every(Number.isFinite))
    }
   }
  }
 }
 for(const [j,factor] of factors.entries()){
  const values=(k,key)=>data.map(s=>mean(s.rows[j].copies.map(row=>row[k][key])))
  console.log(factor,'late | error | effort | after | recovery')
  for(const k of L.modes)console.log(k,['late','error','effort','after','recovery'].map(x=>mean(values(k,x)).toFixed(4)))
  for(const k of ['freeze','replay'])console.log('error versus '+k,paired(values('learn','error'),values(k,'error')))
  console.log('after versus freeze',paired(values('learn','after'),values('freeze','after')))
 }
}
const fresh=process.argv[2]==='--run'
const data=fresh?study():require('./optic-results.json')
report(data)
if(fresh)fs.writeFileSync('optic-results.json',JSON.stringify(data)+'\n')
