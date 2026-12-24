'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const R=require('./sequence'),T=require('./sequence-trial')
const {paired}=require('./silver-report.cjs')
const {seeds,modes}=require('./sequence-study.cjs')
function exam(){
 const rows=Object.fromEntries(Object.keys(T.ways).map(way=>[way,{all:0,exact:0,small:0,large:0,erased:0,shuffled:0}]))
 for(let i=0;i<64;i++){
  const seed=Math.imul(701+i,0x49621a3)>>>0,brain=R.train(seed),sham=R.train(seed,96,true)
  for(let n=1;n<=12;n++)for(const [way,row] of Object.entries(rows)){
   const key=seed^Math.imul(n,0x372673d)
   const correct=(b,erase)=>{
    const end=T.trial(b,key,n,way,erase).at(-1)
    assert.equal(end.truth,n)
    return +(Math.round(end.amount)===n)
   }
   row.all++
   const exact=correct(brain,false)
   row.exact+=exact
   row[n<=4?'small':'large']+=exact
   row.erased+=correct(brain,true)
   row.shuffled+=correct(sham,false)
  }
 }
 console.table(rows)
 return rows
}
function report(dir){
 const data=dir?Object.fromEntries(modes.map(mode=>[mode,seeds.map((_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'-'+mode+'.json')))])):require('./sequence-results.json')
 const measurements=(m,k)=>data[m].map(r=>r[k]??r.basins.reduce((n,b)=>n+(k==='pebbles'?b.materials.placed:b[k]),0))
 const sum=arr=>arr.reduce((n,v)=>n+v,0)
 const outcomes=['placed','pebbles','attempts','finished','alive','adults']
 for(const m of modes){
  assert.equal(data[m].length,12)
  for(const [i,r] of data[m].entries()){
   assert.equal(r.mode,m);assert.equal(r.seed,seeds[i])
   assert.equal(r.basins.length,3)
   assert.equal(r.error.length,3);assert(r.error.every(v=>v>=0&&v<1e-5))
   for(const [j,b] of r.basins.entries()){
    const ref=data.sequence[i].basins[j]
    assert.equal(b.need,ref.need);assert.equal(b.sites,ref.sites)
    assert(b.materials.grips>=b.materials.placed&&b.materials.placed<=b.placed)
    assert.equal(b.placed,b.attempts+b.skips)
    assert.equal(b.lifts,b.drops+b.carried)
    if(m!=='map')assert.deepEqual(b.sequence,R.train())
   }
   if(m==='sequence'){
    assert.equal(r.overall.trials,measurements(m,'placed')[i])
    assert(r.returns.trials<=r.overall.trials)
    for(const group of [r.overall,r.returns])for(const value of Object.values(group))assert(value>=0&&value<=group.trials)
   }
  }
  console.log(m,Object.fromEntries(outcomes.map(k=>[k,sum(measurements(m,k))])))
  if(m!=='sequence')for(const k of outcomes.slice(2))console.log('sequence minus '+m,k,paired(measurements('sequence',k),measurements(m,k)))
 }
 for(const key of ['overall','returns']){
  console.log(key,Object.fromEntries(Object.keys(data.sequence[0][key]).map(k=>[k,sum(data.sequence.map(r=>r[key][k]))])))
  for(const m of ['instant','map'])console.log('sequence minus '+m,paired(...['sequence',m].map(method=>data.sequence.map(r=>100*r[key][method]/r[key].trials))))
 }
 if(dir)fs.writeFileSync('sequence-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module){
 exam()
 if(process.argv[2]!=='--exam')report(process.argv[2])
}
module.exports={exam,report}
