'use strict'
// Hold learned body, starting position and local water fixed for each trio.
const fs=require('node:fs'),assert=require('node:assert/strict')
const G=require('./grazing'),T=require('./grazing-trial'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'drift-school-'+i)
const methods=['watch','ignore','reverse']
const faces=[{z:88,radius:72,y:8,offset:-3},{z:68,radius:45,y:-6,offset:2}]
const flows=[-.55,0,.55]
const sum=a=>a.reduce((n,b)=>n+b,0)
function run(seed){
 const p=T.pool(seed)
 const pupils=p.cells.map(c=>{
  const cruise=T.cruise(p,c).memory
  return [false,true].map(deflect=>flows.map(surge=>faces.map(face=>{
   const rows=methods.map(method=>{
    const r=T.swim(p,c,G.prior,method==='ignore'?'practice':'closing',
     {...face,cruise,deflect,surge,record:true,invert:method==='reverse'})
    assert.equal(r.gain,G.prior)
    return [r.bite,r.scattered,r.tick,r.pain]
   })
   return rows
  })))
 })
 return {seed,pupils}
}
const build=process.argv.includes('--run')
const data=build?seeds.map(run):require('./closing-study.json')
assert.deepEqual(data.map(s=>s.seed),seeds)
for(const s of data){
 assert.equal(s.pupils.length,8)
 for(const p of s.pupils){
  assert.equal(p.length,2)
  for(const water of p){
   assert.equal(water.length,flows.length)
   for(const flow of water){
    assert.equal(flow.length,faces.length)
    for(const rows of flow){
     assert.equal(rows.length,3)
     for(const [bite,lost,ticks,pain] of rows)
      assert(bite+lost<=1&&ticks>0&&ticks<=72&&pain>=0&&pain<=1)
    }
   }
  }
 }
}
for(const [i,label] of ['straight','bent'].entries()){
 for(const j of [0,1,2,-1]){
  const n=j===-1?48:16
  const scores=(method,measure)=>data.map(s=>sum(s.pupils.flatMap(p=>
   (j===-1?p[i].flat():p[i][j]).map(face=>face[method][measure]))))
  const outcomes=methods.map((_,k)=>[sum(scores(k,0)),sum(scores(k,1)),
   +(sum(scores(k,2))/(12*n)).toFixed(2),+(sum(scores(k,3))/(12*n)).toFixed(3)])
  const gap=paired(scores(0,0),scores(1,0)).map(x=>+(100*x/n).toFixed(2))
  console.log(label,flows[j]??'all',JSON.stringify(outcomes),gap)
 }
}
if(build)fs.writeFileSync('closing-study.json',JSON.stringify(data)+'\n')
