'use strict'
const {seeds,modes}=require('./rival-study.cjs')
const {school}=require('./rival-school.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const summary={},oceans=[]
for(const label of [...modes,'paired-fixed','paired-learn']){
 const paired=label.startsWith('paired-'),mode=label.replace('paired-','')
 const s=summary[label]={survived:0,rivals:0,changes:0,encounters:0,updates:0,starts:[0,0,0],leads:0,meals:0,rebuffed:0}
 for(const seed of seeds){
  const r=JSON.parse(fs.readFileSync(process.argv[2]+'/'+label+'-'+seed+'.json'))
  assert(r.error<1e-5&&r.seed===seed&&r.mode===mode&&r.ticks===(paired?180:900))
  const previous=oceans.find(x=>x.seed===seed)
  const founders=r=>r.rows.slice(0,6).map(h=>[h.id,h.style])
  if(previous){
   assert.equal(previous.opening,r.opening)
   assert.deepEqual(founders(previous),founders(r))
  }
  oceans.push(r)
  s.survived+=r.rows.slice(0,6).filter(h=>h.alive).length
  for(const h of r.rows){
   for(const k of ['rivals','encounters','updates','changes','leads','rebuffed'])s[k]+=h[k]||0
   s.meals+=h.meals.reduce((a,b)=>a+b,0)+(h.rivals||0)
   if(h.starts)h.starts.forEach((n,i)=>s.starts[i]+=n)
  }
 }
}
const pairs=seeds.map(seed=>JSON.parse(fs.readFileSync(process.argv[2]+'/age-'+seed+'.json')))
const twins=school().map(({name,style,d,trials})=>({name,style,d,view:[trials[0].range,trials[0].size],
 results:trials.map(t=>[t.choice,...t.scores.map(v=>+v.toFixed(4))])}))
console.log('const RivalResults='+JSON.stringify({twins}))
fs.writeFileSync('rival-oceans.json',JSON.stringify({summary,oceans,pairs},null,1)+'\n')
