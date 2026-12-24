'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {seeds,duration}=require('./silver-study.cjs'),{modes}=require('./shoal')
const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0)
function paired(a,b){
 const d=a.map((v,i)=>v-b[i]),m=sum(d,x=>x)/12
 const h=2.201*Math.sqrt(sum(d,x=>(x-m)**2)/132)
 return [m,m-h,m+h].map(x=>+x.toFixed(6))
}
function report(){
 const dir=process.argv[2]
 const data=dir?Object.fromEntries(modes.map(mode=>[mode,seeds.map(seed=>
  JSON.parse(fs.readFileSync(dir+'/'+seed+'-'+mode+'.json')))])):require('./silver-results.json')
 const history=(mode,i)=>data[mode].map(r=>r.history.at(-1)[i])
 for(const mode of modes){
  const rows=data[mode]
  assert.equal(rows.length,12)
  rows.forEach((r,i)=>{
   assert.equal(r.seed,seeds[i])
   assert.equal(r.mode,mode)
   assert.deepEqual(r.opening,data.mute[i].opening)
   assert.equal(r.history.length,duration/250)
   assert(r.errors.length===3&&r.errors.every(e=>e>=0&&e<1e-5))
   assert.equal(r.schools.length,3)
   assert.equal(sum(r.schools,s=>s.n),r.history.at(-1)[3])
   for(const s of r.schools){
    assert.equal(s.mode,mode)
    assert.equal(s.founders,6)
    assert.equal(s.founders+s.births-s.deaths-s.eaten,s.n)
    assert.equal(s.scores.n,s.lessons)
    assert.equal(s.scores.hits,s.positives)
    assert.equal(s.scores.net,s.error)
    assert.equal(s.scores.rate,s.reference)
    for(const k of ['net','rate','pooled','elapsed'])assert(s.scores[k]>=0&&s.scores[k]<=s.lessons)
    if(mode==='mute')assert.equal(s.hesitations,0)
   }
   let survivors=18,adults=0
   for(const row of r.history){
    assert(row[4]<=survivors&&row[4]<=row[3]&&row[5]>=adults)
    survivors=row[4];adults=row[5]
   }
  })
  const s=rows.flatMap(r=>r.schools),total=k=>sum(s,b=>b[k])
  console.log(mode,'founders, adults, captures, cautions, bites, lessons, positives, worst error',
   sum(history(mode,4),Number),sum(history(mode,5),Number),total('eaten'),total('hesitations'),total('bites'),total('lessons'),total('positives'),Math.max(...rows.flatMap(r=>r.errors)))
  const keys=['net','rate','pooled','elapsed']
  console.log('Brier',keys.map(k=>sum(s,b=>b.scores[k])/total('lessons')))
  if(mode==='mute'){
   const loss=k=>rows.map(r=>sum(r.schools,s=>s.scores[k])/sum(r.schools,s=>s.scores.n))
   for(const k of keys.slice(0,3))console.log('elapsed minus '+k,paired(loss('elapsed'),loss(k)))
  }
  if(mode!=='elapsed')for(const i of [4,5])console.log('elapsed minus '+mode,i===4?'surviving founders':'adult offspring',paired(history('elapsed',i),history(mode,i)))
 }
 if(dir)fs.writeFileSync('silver-results.json',JSON.stringify(data)+'\n')
}
if(require.main===module)report()
module.exports={paired}
