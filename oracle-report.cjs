'use strict'
// Regenerate the small public tables from raw observations. All
// comparisons use the same 24 initial seas as the independent units.
const assert=require('node:assert/strict')
const {modes,seeds,duration}=require('./oracle-sea.cjs')
const sum=(xs,f=x=>x)=>xs.reduce((n,r)=>n+f(r),0)
const mean=(xs,f)=>sum(xs,f)/xs.length
const round=x=>+x.toFixed(4)
function summarise(data,events){
 assert.equal(data.length,modes.length*seeds.length)
 assert.deepEqual(events.output.map(r=>r.seed),seeds)
 const table={},matched=[]
 for(const mode of modes){
  const rows=data.filter(r=>r.mode===mode)
  assert.deepEqual(rows.map(r=>r.seed),seeds)
  table[mode]=rows.map(({fish,ticks},i)=>{
   const reference=events.output[i].founders
   assert.equal(fish.length,8)
   assert.equal(ticks,duration)
   assert.deepEqual(fish.map(f=>f.id),reference.map(([id])=>id))
   assert.equal(new Set(fish.map(f=>f.id)).size,8)
   const base=data.find(r=>r.seed===seeds[i]&&r.mode==='native')
   for(const [j,r] of fish.entries()){
    assert.equal(r.start,base.fish[j].start)
    assert(r.lived>0&&r.lived<=duration)
    assert.equal(r.end??duration,r.lived)
    assert.equal(r.alive,+!r.end)
    assert(r.distress>=0&&r.distress<=r.lived)
    assert(r.harm>=0&&r.harm<=r.bites)
    assert(Math.abs(r.swallowed-r.gut-r.absorbed)<1e-6)
    if(mode==='native'){
     assert.equal(r.balance,reference[j][1])
     const meals=events.output[i].bites.filter(b=>b[0]===r.id)
     assert.equal(r.bites,meals.length)
     assert.equal(r.harm,meals.filter(b=>b[9]<0).length)
     assert(Math.abs(sum(meals,b=>b[9])-r.swallowed)<1e-6)
    }
    if(!mode.startsWith('direct-'))assert.equal(r.steered,0)
    if(!['location','both','falseMap','arrival'].includes(mode.split('-')[1]))assert.equal(r.remote,0)
    if(['value','both','arrival'].includes(mode.split('-')[1]))assert.equal(r.harm,0)
   }
   const fields=['net','retained','eggs','lived','bites','harm','absorbed','swallowed','packets','directed','redirects','remote','shuffled','steered']
   const row=Object.fromEntries(fields.map(k=>[k,mean(fish,r=>r[k])]))
   row.survival=100*mean(fish,r=>r.alive)
   row.distress=100*sum(fish,r=>r.distress)/sum(fish,r=>r.lived)
   row.gut=mean(fish,r=>r.alive*r.gut)
   row.lost=mean(fish,r=>r.alive?0:r.gut)
   row.reserve=mean(fish,r=>r.alive*r.balance)
   row.inTransit=mean(fish,r=>r.alive*r.packets)
   assert(Object.values(row).every(Number.isFinite))
   return row
  })
 }
 for(const {seed,bites} of events.output){
  const seen=new Set()
  const record={seed,total:bites.length,instant:0,n:0,harm:0,turnBad:0,turnGood:0,now:0,eta:0,arrival:0,actual:0,mae:0,projectedError:0,delay:0}
  for(const [id,,t,,kind,first,v,,estimated,e] of bites){
   const key=id+'-'+t
   assert(!seen.has(key));seen.add(key)
   assert(first<=t)
   if(kind>2)continue
   if(first===t){record.instant++;continue}
   record.n++
   record.delay+=t-first
   if(e<0)record.harm++
   if(v>=0&&e<0)record.turnBad++
   if(v<0&&e>=0)record.turnGood++
   record.actual+=e
   if(v>=0)record.now+=e
   if(estimated>=0)record.eta+=e
   if(e>=0)record.arrival+=e
   record.mae+=Math.abs(e-v)
   record.projectedError+=Math.abs(e-estimated)
  }
  assert(record.n>0)
  matched.push(record)
 }
 return {seeds,table,matched}
}
function paired(xs){
 const m=mean(xs),n=xs.length
 assert.equal(n,24)
 const band=2.068658*Math.sqrt(sum(xs,x=>(x-m)**2)/(n*(n-1)))
 return [m,m-band,m+band].map(round).join(' ')+' ('+xs.filter(x=>x>0).length+' positive)'
}
function report({table,matched}){
 const metrics=['net','retained','bites','harm','distress','survival','gut','lived','eggs']
 console.log('policy',metrics.join(' '))
 for(const [mode,rows] of Object.entries(table))console.log(mode,metrics.map(k=>round(mean(rows,r=>r[k]))).join(' '))
 const compare=(a,b,k='net')=>console.log(a,'minus',b,k,paired(table[a].map((r,j)=>r[k]-table[b][j][k])))
 for(const family of ['combined-','direct-']){
  for(const [a,b] of [['value','local'],['location','local'],['value','location'],['both','local'],['both','location'],['value','falseLocal'],['both','falseMap'],['falseMap','location'],['arrival','both']]){
   compare(family+a,family+b)
  }
  compare(family+'local','native')
  const get=(key,i)=>table[family+key][i].net
  console.log(family,'interaction',paired(table.native.map((_,i)=>get('both',i)-get('value',i)-get('location',i)+get('local',i))))
  for(const k of ['retained','distress','survival'])compare(family+'both',family+'local',k)
 }
 for(const key of ['local','value','location','both','arrival'])compare('direct-'+key,'combined-'+key)
 for(const key of ['distress','survival','retained','eggs','lived'])compare('direct-both','combined-both',key)
 const total=k=>sum(matched,r=>r[k])
 console.log('Matched bites',Object.fromEntries(Object.keys(matched[0]).slice(1).map(k=>[k,round(total(k))])))
 for(const k of ['actual','now','eta'])console.log('Perfect arrival minus',k,paired(matched.map(r=>(r.arrival-r[k])/r.n)))
}
if(require.main===module){
 const summary=summarise(require('./oracle-results.json'),require('./oracle-bites.json'))
 if(process.argv.includes('--json'))console.log(JSON.stringify(summary))
 else report(summary)
}
module.exports={summarise,report,paired}
