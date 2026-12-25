'use strict'
const {run}=require('./shell-seas.cjs'),{paired}=require('./silver-report.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict')
const I=require('./impact'),H=require('./hydro'),R=require('./release-touch')
const modes=['impact','skin','skinFixed','skinCoast']
const seeds=Array.from({length:12},(_,i)=>'slipstream-live-'+i)
const sum=xs=>xs.reduce((s,v)=>s+v,0)
function trial(i){
 const seed=seeds[i%12],mode=modes[Math.floor(i/12)]
 const move=H.move,plan=I.plan,prev=new WeakMap(),eligible=new WeakSet()
 const q={seed,mode,strokes:0,contacts:0,pain:0,repeats:0,ready:0,readyRepeats:0,readyHits:0,
  renewed:0,readyPain:0,grazed:0,scattered:0,counts:Array(8).fill(0),lessons:0,error:0,fixedError:0}
 I.plan=(p,c,a)=>{
  plan(p,c,a)
  if(R.reason(c,a)==='ready')eligible.add(a)
 }
 H.move=(p,c,a,...rest)=>{
  if(c.hunter)return move(p,c,a,...rest)
  const prior=c.rim.bumps,hits=c.pain.hits
  move(p,c,a,...rest)
  const hit=c.rim.bumps>prior,hurt=c.pain.hits>hits,repeat=hit&&prev.get(c)===c.age-1
  q.strokes++;q.contacts+=+hit;q.pain+=+hurt;q.repeats+=+repeat
  if(hit)prev.set(c,c.age)
  if(eligible.has(a)){
   q.ready++;q.readyRepeats+=+repeat;q.readyHits+=+hit;q.readyPain+=+hurt
   q.renewed+=+c.hydro.touch.raw.some(v=>v>0)
  }
 }
 try{
  const r=run(seed,'tracks',mode,'fork',(w,t)=>{
   if(t!==600)return
   for(const {film,release:s} of w.basins){
    q.grazed+=film.bites;q.scattered+=film.scattered
    if(!s)continue
    s.counts.forEach((n,i)=>q.counts[i]+=n)
    for(const k of ['lessons','error','fixedError'])q[k]+=s[k]
   }
  })
  return {...q,alive:r.alive}
 }finally{I.plan=plan;H.move=move}
}
function report(rows){
 assert.equal(rows.length,48)
 for(const [i,r] of rows.entries()){
  assert.equal(r.mode,modes[Math.floor(i/12)])
  assert.equal(r.seed,seeds[i%12])
  assert.equal(sum(r.counts),r.mode==='impact'?0:r.ready)
  assert.equal(r.lessons,r.mode==='skin'?r.ready:0)
  assert(r.readyRepeats<=r.readyHits&&r.readyHits<=r.contacts&&r.readyRepeats<=r.repeats)
  assert(r.alive<=93&&r.pain<r.strokes&&r.renewed<=r.ready)
  for(const k of Object.values(r).slice(2).flat())assert(Number.isFinite(k)&&k>=0)
 }
 const groups=modes.map(mode=>rows.filter(r=>r.mode===mode))
 console.log(modes.join(' '),'| personal minus original, fixed, coast · paired 95% intervals')
 for(const key of ['strokes','contacts','pain','repeats','ready','readyRepeats','readyHits','renewed','readyPain','grazed','scattered','alive']){
  console.log(key,...groups.map(g=>sum(g.map(r=>r[key]))))
  if(key!=='strokes'){
   const values=groups.map(g=>g.map(r=>key==='alive'?r.alive:1000*r[key]/r.strokes))
   console.log(' per sea or 1k strokes',...[0,2,3].map(i=>paired(values[1],values[i])))
  }
 }
 const g=groups[1],n=sum(g.map(r=>r.ready))
 console.log('choices',g[0].counts.map((_,i)=>sum(g.map(r=>r.counts[i]))))
 console.log('pressure Brier',sum(g.map(r=>r.error))/n,sum(g.map(r=>r.fixedError))/n,
  paired(g.map(r=>r.error/r.ready),g.map(r=>r.fixedError/r.ready)))
}
if(require.main===module){
 const dir=process.argv[2]
 if(dir==='--one')console.log(JSON.stringify(trial(+process.argv[3])))
 else{
  const rows=dir?Array.from({length:48},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./release-live.json')
  report(rows)
  if(dir)fs.writeFileSync('release-live.json',JSON.stringify(rows,null,1)+'\n')
 }
}
