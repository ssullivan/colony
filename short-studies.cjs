'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {mean}=require('./web-report')
const sum=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)
const list=Array.from({length:12},(_,i)=>'longwater-'+i)
function stats(rows,measure){
 const left=rows.map(r=>measure(r,0)),right=rows.map(r=>measure(r,1))
 const changes=left.map((v,i)=>right[i]-v)
 const avg=xs=>mean(xs,x=>x),d=avg(changes)
 const margin=2.201*Math.sqrt(sum(changes,x=>(x-d)**2)/(11*12))
 return [avg(left),avg(right),d,d-margin,d+margin].map(x=>+x.toFixed(4))
}
function compareTransitions(sets,full){
 assert.equal(sets.length,12)
 for(const [i,set] of sets.entries()){
  assert.deepEqual(set.map(r=>r.mode),['hunt','fry','overlap'])
  for(const [k,r] of set.entries()){
   assert.equal(r.seed,list[i])
   assert.equal(r.end,500)
   assert(r.worst<1e-5&&r.grazerTicks>0&&Number.isFinite(r.grazerIntake))
   assert.equal(r.founders.length,15)
   if(full&&k<2){
    const ref=k?full[i]:require('./web-hunt-results.json')[i]
    assert.deepEqual(r.history,ref.history.slice(0,2).map(line=>line.slice(0,2)))
   }
   for(const [j,c] of r.founders.entries()){
    assert.equal(c.id,set[0].founders[j].id)
    assert(c.small>=c.harm&&c.small>=c.late)
    assert(!c.absorbed||c.first&&c.absorbed>c.first&&c.absorbed<=500)
    assert(!c.death||!c.first||c.first<c.death)
    assert(!c.first||k===0||c.first>180)
    if(!k)assert(!c.small)
    if(k<2)assert(!c.late)
    if(k===2){
     assert.equal(c.reserve,set[1].founders[j].reserve)
     assert.equal(c.small-c.late,set[1].founders[j].small)
    }
    if(full&&k<2){
     const pair=full[i].founders[j]
     assert.equal(c.id,pair.id)
     assert.equal(c.reserve,pair.energy[k])
     assert.equal(c.first,pair.first[k]<=500?pair.first[k]:null)
     assert.equal(c.death,pair.death[k]<=500?pair.death[k]:null)
     if(k)assert.equal(c.small,pair.small)
    }
   }
  }
 }
 for(const k of [0,1]){
  const pair=sets.map(r=>r.slice(k,k+2))
  console.log(pair[0][0].mode,'vs',pair[0][1].mode,'paired means, difference, 95% interval')
  for(const [label,f] of [
   ['Reached maturity',c=>c.reserve!=null],['Energy at maturity, dead count zero',c=>c.reserve??0],
   ['Caught fish',c=>!!c.first],['Absorbed fish',c=>!!c.absorbed],
   ['Alive at 500',c=>!c.death],['Plankton meals at ages 180–279',c=>c.late],
   ['Bad bites',c=>c.harm]
  ])console.log(label,stats(pair,(r,i)=>mean(r[i].founders,c=>+f(c))))
  console.log('Net grazer absorption per 100 ticks',stats(pair,(r,i)=>100*r[i].grazerIntake/r[i].grazerTicks))
 }
 for(const k of [0,1,2]){
  const founders=sets.flatMap(r=>r[k].founders)
  console.log(sets[0][k].mode,'reached, captured, absorbed, lived, late bites, late feeders',
   ...[c=>c.reserve!=null,c=>!!c.first,c=>!!c.absorbed,c=>!c.death,c=>c.late,c=>!!c.late].map(f=>sum(founders,c=>+f(c))))
 }
}
function diagnostic(sets){
 const original=require('./transition-results.json'),pods=require('./copepod-results.json')
 assert.equal(sets.length,12)
 for(const [i,set] of sets.entries()){
  assert.deepEqual(set.map(r=>r.mode),['neutral','pods'])
  assert.deepEqual(set[1].history,pods[i].history.slice(0,2).map(line=>line.slice(0,2)))
  for(const r of set){
   assert.equal(r.seed,list[i])
   assert(r.end===500&&r.worst<1e-5)
   assert.deepEqual(r.founders.map(c=>c.id),original[i][1].founders.map(c=>c.id))
   for(const c of r.founders){
    assert(!c.absorbed||c.first&&c.absorbed>c.first&&c.absorbed<=500)
    assert(!c.first||c.first>180)
    assert(c.small>=c.harm&&!c.late)
   }
  }
 }
 for(const k of [0,1]){
  const pair=sets.map((row,i)=>[original[i][1],row[k]])
  const founders=sets.flatMap(r=>r[k].founders)
  console.log('Plankton first vs',sets[0][k].mode)
  for(const [label,f] of [['Alive',c=>!c.death],['Absorbed fish',c=>!!c.absorbed],
   ['Reserves at maturity',c=>c.reserve??0],['Negative potential meals',c=>c.harm]]){
   console.log(label,sum(founders,c=>+f(c)),stats(pair,(r,i)=>mean(r[i].founders,c=>+f(c))))
  }
 }
}
function comparePods(rows,full){
 assert.equal(rows.length,12)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,list[i])
  assert.equal(r.end,1500)
  assert.equal(r.history.length,6)
  assert.equal(r.basins.length,3)
  assert.equal(r.errors.length,3)
  assert(r.errors.every(e=>e>=0&&e<1e-5))
  if(full)assert.deepEqual(r.opening,full[i].basins.map(b=>b.opening))
  for(const b of r.basins){
   assert.equal(b.n,b.founders+b.births-b.deaths-b.grazer-b.hunter)
   assert(b.founders<=16&&b.grazed>=0&&b.energy>=0&&b.energy<=72*b.n)
   assert([b.n,b.founders,b.births,b.deaths,b.grazer,b.hunter].every(n=>Number.isSafeInteger(n)&&n>=0))
  }
  assert.equal(r.history[5][2],sum(r.basins,b=>b.n))
 }
 const basins=rows.flatMap(r=>r.basins)
 console.log('Copepods over 15 days')
 for(const k of ['founders','births','grazer','hunter','deaths','n','grazed'])console.log(k,sum(basins,b=>b[k]))
 console.log('Largest error',Math.max(...rows.flatMap(r=>r.errors)),'highest generation',Math.max(...basins.map(b=>b.peakGen)))
 console.log('Continuous presence',rows.filter(r=>r.missing[2]==null).length,'seas')
 console.log('Occupied basins',basins.filter(b=>b.n).length)
 if(full){
  const pair=rows.map((r,i)=>[full[i].history[5],r.history[5].filter((_,j)=>j!==2)])
  for(const [k,label] of ['grazers','hunters','grazer founders','adult young'].entries())
   console.log(label,'prey switch alone vs with copepods',stats(pair,(r,i)=>r[i][k]))
 }
}
if(require.main===module){
 const dir=process.argv[2]
 if(dir){
  const target=process.argv[3]
  assert(['pods','overlap','diagnostic'].includes(target))
  const data=list.map((_,i)=>JSON.parse(fs.readFileSync(path.join(dir,target,i+'.json'),'utf8')))
  const name=target==='pods'?'copepod-results.json':target==='diagnostic'?'diagnostic-results.json':'transition-results.json'
  if(target==='pods')comparePods(data)
  else if(target==='diagnostic')diagnostic(data)
  else compareTransitions(data)
  fs.writeFileSync(name,JSON.stringify(data)+'\n')
 }else{
  const full=require('./web-fry-results.json')
  compareTransitions(require('./transition-results.json'),full)
  comparePods(require('./copepod-results.json'),full)
  diagnostic(require('./diagnostic-results.json'))
 }
}
