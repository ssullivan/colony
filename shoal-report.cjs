'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path')
const previous=require('./copepod-results.json')
const sum=(rows,f)=>rows.reduce((s,x)=>s+f(x),0),mean=(xs,f)=>sum(xs,f)/xs.length
const modes=['shoal','mute','learn']
const raw=process.argv[2]?Object.fromEntries(modes.map(mode=>[mode,previous.map((_,i)=>
 JSON.parse(fs.readFileSync(path.join(process.argv[2],mode,i+'.json'),'utf8')))])):require('./shoal-results.json')
const total=(r,k)=>sum(r.schools,s=>s[k])
for(const mode of modes){
 const rows=raw[mode]
 assert.equal(rows.length,12)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,previous[i].seed)
  assert.deepEqual(r.opening,previous[i].opening)
  assert.equal(r.end,1500)
  assert.equal(r.history.length,6)
  assert(r.errors.length===3&&r.errors.every(e=>e>=0&&e<.00001))
  assert.equal(r.schools.length,3)
  assert.equal(total(r,'n'),r.history[5][3])
  assert.equal(sum(r.basins,b=>b.n),r.history[5][2])
  for(const [j,s] of r.schools.entries()){
   const b=r.basins[j]
   assert.equal(s.founders,6)
   assert.equal(s.n,s.founders+s.births-s.deaths-s.eaten)
   assert(s.eaten<=s.captures&&s.grouped<=s.ticks&&s.n<=18)
   assert.equal(b.silver,s.bites)
   assert.equal(b.n,b.founders+b.births-b.deaths-b.grazer-b.hunter-b.silver)
   assert.equal(s.mode??'shoal',mode)
   if(mode!=='shoal'){
    assert(s.positives<=s.lessons&&s.lessons<s.ticks)
    assert(s.error>=0&&s.reference>=0&&s.error<=s.lessons)
    if(mode==='mute')assert.equal(s.hesitations,0)
   }
  }
 }
 const n=k=>sum(rows,r=>total(r,k))
 console.log(mode,Object.fromEntries(['founders','births','deaths','eaten','n','bites','captures','ticks','grouped'].map(k=>[k,n(k)])),
  'Empty basins',rows.flatMap(r=>r.schools).filter(s=>!s.n).length,
  'Worst error',Math.max(...rows.flatMap(r=>r.errors)))
 if(mode!=='shoal')console.log('Cases, positives, Brier score, running rate score, cautious strokes',n('lessons'),n('positives'),n('error')/n('lessons'),n('reference')/n('lessons'),n('hesitations'))
}
function contrast(left,right,f){
 const delta=left.map((r,i)=>f(right[i])-f(r)),m=mean(delta,x=>x)
 const spread=2.201*Math.sqrt(sum(delta,x=>(x-m)**2)/132)
 return [mean(left,f),mean(right,f),m,m-spread,m+spread].map(n=>+n.toFixed(5))
}
for(const mode of ['shoal','mute']){
 console.log(mode,'vs learn, paired means, difference, 95% t interval')
 for(const key of ['n','births','eaten','deaths','bites','captures'])console.log(key,contrast(raw[mode],raw.learn,r=>total(r,key)))
 for(const [i,k] of ['grazers','hunters','copepods','silvers','grazer founders','adult young'].entries())console.log(k,contrast(raw[mode],raw.learn,r=>r.history[5][i]))
}
console.log('Without silvers vs learning silvers')
for(const [i,k] of ['grazers','hunters','copepods'].entries())console.log(k,contrast(previous,raw.learn,r=>r.history[5][i]))
if(process.argv[2])fs.writeFileSync('shoal-results.json',JSON.stringify(raw)+'\n')
