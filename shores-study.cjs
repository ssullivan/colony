'use strict'
// Compare each shore run with the matching full food web in v94.
const assert=require('node:assert/strict'),path=require('node:path')
const {seeds}=require('./energy-study.cjs'),{outcomes}=require('./energy-report.cjs')
const control=require('./energy-results.json').arms.family
const rows=[]
for(const seed of seeds){
 const r=require(path.resolve(process.argv[2],seed+'.json'))
 const v=control.perSeed.find(o=>o.seed===seed)
 assert(r.seed===seed&&r.ticks===1500&&r.care&&r.marks&&r.rate===1&&!r.starter)
 assert(r.worst<1e-8&&r.chain.maxBasinError<1e-5)
 assert.deepEqual(r.banks.map(s=>s.sites.length),[4,2,4,2,4])
 const pair={seed,original:{},planted:{}}
 for(const role of ['grazer','hunter']){
  const a=outcomes(r.fish.filter(c=>c.role===role))
  assert.equal(a.founders,v[role].founders)
  for(const [side,result] of [['original',v[role]],['planted',a]]){
   for(const key of ['survived','born','adultYoung','captures','energyDeaths'])
    pair[side][role+'_'+key]=result[key]
  }
 }
 for(const [side,data] of [['original',v],['planted',r]]){
  pair[side].silversEaten=data.chain.silversEaten
  pair[side].coverChoices=data.family.cover
  pair[side].updates=data.family.updates
 }
 for(const k of ['fryTicks','covered','meals','caught'])pair.planted[k]=r.banks.reduce((n,s)=>n+s[k],0)
 rows.push(pair)
}
const sum=key=>Object.fromEntries(Object.keys(rows[0][key]).map(k=>[k,rows.reduce((n,r)=>n+r[key][k],0)]))
console.log(JSON.stringify({ticks:1500,original:sum('original'),planted:sum('planted'),rows},null,2))
