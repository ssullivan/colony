'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const G=require('./grazing'),T=require('./grazing-trial'),{paired}=require('./silver-report.cjs')
const seeds=Array.from({length:12},(_,i)=>'first-landing-'+i)
const {calibration}=require('./grazing-deadline.json')
const tuned={fast:calibration[0].drive,fixed:calibration[1].drive,patient:calibration[2].drive}
const modes=['own','erase','swap','fixed','fast','patient','touch','naive']
const conditions=[
 {z:68,radius:45,y:-6,offset:2,surge:0},
 {z:88,radius:72,y:8,offset:-3,surge:0},
 {z:67,radius:64,y:7,offset:-4,surge:-.14},
 {z:85,radius:41,y:-7,offset:4,surge:.14}
]
function test(seed){
 const p=T.pool(seed),memories=p.cells.map(c=>T.cruise(p,c).memory)
 return {seed,pupils:p.cells.map((c,i)=>{
  const own=memories[i],swap=memories[(i+1)%memories.length]
  const gain=T.swim(p,c,G.prior,'learn',{train:true}).gain
  const pupil={drive:G.practice.command(own),updates:own.updates}
  for(const key of modes){
   const cruise=key==='own'?own:key==='swap'?swap:null
   const method=key in tuned||['touch','naive'].includes(key)?'learn':'practice'
   const g=key in tuned?G.goal/tuned[key]:key==='touch'?gain:G.prior
   pupil[key]=conditions.map(config=>{
    const r=T.swim(p,c,g,method,{...config,cruise,stop:144})
    assert.equal(r.gain,g)
    if(method==='practice')assert.equal(r.drive,G.practice.command(cruise))
    return [r.tick,r.bite,r.scattered]
   })
  }
  return pupil
 })}
}
const build=process.argv.includes('--run')
const data=build?seeds.map(test):require('./practice-study.json')
assert.deepEqual(data.map(s=>s.seed),seeds)
for(const s of data){
 assert.equal(s.pupils.length,8)
 for(const p of s.pupils){
  assert(p.updates>=0&&p.updates<=32&&p.drive>0&&p.drive<1)
  for(const key of modes){
   assert.equal(p[key].length,4)
   for(const [tick,bite,scatter] of p[key])assert(tick<=144&&tick>0&&bite+scatter<=1)
  }
 }
}
for(const stop of [72,48,144]){
 const n=(key,j)=>data.map(s=>s.pupils.flatMap(p=>p[key]).reduce((a,q)=>a+(q[0]<=stop?q[j]:0),0))
 const sum=v=>v.reduce((a,b)=>a+b,0)
 for(const key of modes.filter(k=>!(k in tuned)||k===({48:'fast',72:'fixed',144:'patient'})[stop]))console.log(stop,key,sum(n(key,1)),'meals',sum(n(key,2)),'lost',paired(n('own',1),n(key,1)).map(x=>(100*x/32).toFixed(1)))
}
if(build)fs.writeFileSync('practice-study.json',JSON.stringify(data)+'\n')
