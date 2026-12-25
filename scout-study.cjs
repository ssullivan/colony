'use strict'
const G=require('./grazing-trial'),T=require('./wayfinding-trial'),S=require('./scout-trial')
const assert=require('node:assert/strict'),fs=require('node:fs'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'shoals-'+i)
const modes=['learn','reverse','roam','inspect','still','erase']
const waters=['pulse','murk']
const metrics=['correct','arrivals','clean','contacts','ticks','spent','starts','improved','entered','blocked']
function run(seed,index){
 let state=3348+index*379
 const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 const pool=G.pool(seed)
 const results={seed}
 for(const water of waters)results[water]=Object.fromEntries(modes.map(mode=>[mode,Object.fromEntries(metrics.map(k=>[k,0]))]))
 for(const c of pool.cells){
  const practice=T.practice(pool,c)
  const lessons=waters.map(w=>S.train(pool,c,w==='pulse',practice))
  const angle=.04+.22*draw(),size=-5+10*draw(),when=8+Math.floor(draw()*9)
  for(const side of [-1,1])for(const heading of [-angle,angle])for(const [i,water] of waters.entries()){
   for(const mode of modes){
    const history=mode==='learn'?lessons[i]:mode==='reverse'?lessons[1-i]:null
    const s=results[water][mode],r=S.swim(pool,c,history?'scout':mode,
     {practice,side,heading,size,opening:i?Infinity:when,history})
    s.blocked+=+r.firstBlocked;s.entered+=+!!r.entry;s.correct+=+r.correct
    s.arrivals+=+r.arrived;s.clean+=+(r.arrived&&!r.bumps)
    s.contacts+=r.bumps;s.ticks+=r.ticks
    for(const k of ['spent','starts','improved'])s[k]+=r[k]
   }
  }
 }
 return results
}
const rows=process.argv.includes('--run')?seeds.map(run):require('./scout-study.json')
assert.deepEqual(rows.map(r=>r.seed),seeds)
for(const water of waters)for(const mode of modes){
 const batch=rows.map(r=>r[water][mode])
 for(const s of batch){
  assert.equal(s.blocked,32)
  assert(s.entered<=32&&s.correct<=s.entered&&s.clean<=s.arrivals&&s.arrivals<=s.entered)
  assert(s.ticks<=32*115&&s.spent<=s.ticks&&s.improved<=s.starts)
  for(const k of metrics)assert(Number.isInteger(s[k])&&s[k]>=0)
 }
 const sums=metrics.map(k=>batch.reduce((n,r)=>n+r[k],0))
 console.log(water,mode,...sums)
 if(mode!=='learn')for(const k of ['correct','clean','ticks']){
  const n=k==='ticks'?1:100
  console.log(k,paired(rows.map(r=>r[water].learn[k]*n/32),batch.map(s=>s[k]*n/32)))
 }
}
if(process.argv.includes('--run'))fs.writeFileSync('scout-study.json',JSON.stringify(rows,null,1)+'\n')
