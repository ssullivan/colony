'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const {start,check}=require('./expanse-check.cjs'),T=require('./passage')
const M=require('./places'),{paired}=require('./silver-report.cjs')
const modes=['original','learned','reversed']
const seeds=Array.from({length:12},(_,i)=>'returning-'+i)
function run(seed,mode){
 const w=start('long',true,seed)
 for(const p of w.basins)if(mode!=='original')p.navigation.outcomes=true
 const founders=new Set(check(w).filter(c=>!c.hunter))
 const stats={seed,mode,lessons:0,choices:0,changed:0,adults:0}
 const {recall,digest}=M
 M.digest=(m,r,share,signal)=>digest(m,r,share,mode==='reversed'?-signal:signal)
 M.recall=(p,c,v,h)=>{
  const route=recall(p,c,v,h)
  if(p.navigation.outcomes&&c.places.records.some(r=>r.credit)){
   p.navigation.outcomes=false
   const alt=recall(p,c,v,h)
   p.navigation.outcomes=true
   if(route||alt)stats.choices++
   if(route?.at!==alt?.at)stats.changed++
  }
  return route
 }
 try{
  for(let i=0;i<900;i++){
   T.advance(w)
   for(const p of w.basins)for(const c of p.cells){
    if(c.age===180&&c.parent!=null)stats.adults++
    if(c.places.records.some(r=>r.credit>0))stats.lessons++
   }
   if(i%50===0)check(w)
  }
 }finally{M.recall=recall;M.digest=digest}
 const now=check(w)
 stats.alive=now.filter(c=>founders.has(c)).length
 stats.meals=w.basins.reduce((n,p)=>n+p.digestion.bites,0)
 stats.harm=w.basins.reduce((n,p)=>n+p.digestion.aversive,0)
 return stats
}
if(process.argv[2]==='--one'){
 const i=Number(process.argv[3])
 console.log(JSON.stringify(run(seeds[Math.floor(i/3)],modes[i%3])))
}else{
 const dir=process.argv[2]
 const data=dir?Array.from({length:36},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./return-seas.json')
 assert.equal(data.length,36)
 for(const [i,r] of data.entries()){
  assert.equal(r.seed,seeds[Math.floor(i/3)])
  assert.equal(r.mode,modes[i%3])
  for(const key of ['lessons','choices','changed','meals','harm','alive','adults'])
   assert(Number.isInteger(r[key])&&r[key]>=0)
  assert(r.alive<=93&&r.meals>=r.harm&&r.choices>=r.changed)
  assert.equal(r.lessons===0,r.mode==='original')
 }
 for(const key of ['lessons','choices','changed','meals','harm','alive','adults']){
  const rows=modes.map(m=>data.filter(r=>r.mode===m).map(r=>r[key]))
  console.log(key,rows.map(xs=>xs.reduce((a,b)=>a+b,0)),paired(rows[1],rows[0]),paired(rows[1],rows[2]))
 }
 if(dir)fs.writeFileSync('return-seas.json',JSON.stringify(data)+'\n')
}
