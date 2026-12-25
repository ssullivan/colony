'use strict'
process.env.COLONY_WIDTH='1440'
const fs=require('node:fs'),assert=require('node:assert/strict')
const E=require('./expanse-check.cjs'),G=require('./grazing'),F=require('./food-web'),T=require('./passage')
const {paired}=require('./silver-report.cjs')
const modes=['learn','slow','erase'],seeds=Array.from({length:12},(_,i)=>'encrust-'+i)
function run(seed,mode){
 const w=E.start('long',true,seed,true)
 require('./pursuit').enable(w,'blend')
 require('./optic').enable(w,'split')
 require('./ledges').enableBank(w)
 for(const p of w.basins)p.navigation.outcomes=p.navigation.trail=true
 G.enable(w,mode==='erase'?'learn':mode==='reset'?'practice':mode)
 const founders=E.check(w).filter(c=>!c.hunter)
 const r={seed,mode,bites:0,scattered:0,lessons:0,students:0,repeat:0,reused:0,attempts:0,alive:0,hits:0}
 const reused=new Set(),foundersSet=new Set(founders)
 if(mode==='recall')Object.assign(r,{seekers:0,searches:0,turns:0,returns:0,empty:0,expired:0,studentsOfTrust:0})
 if(mode==='closing')Object.assign(r,{watched:0,adjusted:0,strokes:0,first:0})
 if(mode==='practice')Object.assign(r,{calibrated:0,early:0,first:0})
 for(let tick=0;tick<600;tick++){
  for(const p of w.basins)for(const c of p.cells){
   if(mode==='practice'&&foundersSet.has(c)&&!c.graze.approaches)c.graze.before=c.graze.cruise?.updates||0
   if(mode==='reset')delete c.graze.cruise
   if(mode==='erase')c.graze.gain=G.prior
   if(c.graze.lessons&&c.graze.approaches&&c.graze.last.age<c.age-8){
    c.graze.earlier??=c.graze.approaches
   }
  }
  T.advance(w)
  if(tick%50===0)E.check(w)
  for(const c of founders)if(c.graze.approaches>c.graze.earlier)reused.add(c)
 }
 r.reused=reused.size
 for(const p of w.basins){
  assert(Math.abs(F.audit(p).error)<.00001)
  r.bites+=p.film.bites;r.scattered+=p.film.scattered;r.lessons+=p.film.lessons
 }
 const alive=new Set(E.check(w))
 for(const c of founders){
  if(mode==='recall'&&c.graze.recall){
   const m=c.graze.recall
   r.seekers+=+(m.searches>0)
   r.studentsOfTrust+=+(m.trust!==.75)
   for(const key of ['searches','turns','returns','empty','expired'])r[key]+=m[key]
  }
  if(mode==='closing'){
   r.watched+=+(c.graze.readings>0)
   r.adjusted+=+(c.graze.adjusted>0)
   r.strokes+=c.graze.adjusted||0
   r.first+=+(c.graze.approaches>0)
  }
  if(mode==='practice'){
   r.calibrated+=+(c.graze.cruise?.updates>=12)
   r.first+=+(c.graze.approaches>0)
   r.early+=+(c.graze.approaches>0&&c.graze.before>=12)
  }
  r.students+=+(c.graze.lessons>0)
  r.repeat+=+(c.graze.lessons>1)
  r.attempts+=c.graze.approaches
  r.alive+=+alive.has(c)
  r.hits+=c.pain.hits
 }
 return r
}
if(require.main!==module)module.exports={run,seeds}
else if(process.argv[2]==='--one'){
 const i=+process.argv[3]
 console.log(JSON.stringify(run(seeds[Math.floor(i/3)],modes[i%3])))
}else{
 const dir=process.argv[2]
 const data=dir?Array.from({length:36},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./grazing-seas.json')
 for(const [i,r] of data.entries()){
  assert.equal(r.mode,modes[i%3])
  assert.equal(r.seed,seeds[Math.floor(i/3)])
  assert(r.alive<=93&&r.students<=93&&r.repeat<=r.students&&r.reused<=r.students)
 }
 for(const k of Object.keys(data[0]).slice(2)){
  const x=modes.map(m=>data.filter(r=>r.mode===m).map(r=>r[k]))
  console.log(k,x.map(v=>v.reduce((a,b)=>a+b,0)),paired(x[0],x[1]),paired(x[0],x[2]))
 }
 if(dir)fs.writeFileSync('grazing-seas.json',JSON.stringify(data,null,1)+'\n')
}
