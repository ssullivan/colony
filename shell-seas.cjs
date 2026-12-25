'use strict'
const {seeds}=require('./grazing-seas.cjs')
const E=require('./expanse-check.cjs'),{audit}=require('./nest-study.cjs'),T=require('./passage')
const {paired}=require('./silver-report.cjs'),fs=require('node:fs'),assert=require('node:assert/strict')
function run(seed,mode,travel,terrain=true,observe=null){
 const w=E.start('long',true,seed,terrain,mode)
 require('./pursuit').enable(w,'blend')
 require('./optic').enable(w,'split')
 require('./ledges').enableBank(w)
 for(const p of w.basins)p.navigation.outcomes=p.navigation.trail=true
 require('./grazing').enable(w,'recall')
 if(travel)require('./wayfinding').enable(w,travel)
 const founders=new Set(E.check(w).filter(c=>!c.hunter))
 for(let i=1;i<=600;i++){
  T.advance(w)
  if(observe)observe(w,i)
  if(i%50===0){
   E.check(w)
   for(const p of w.basins)audit(p)
  }
 }
 const r={seed,mode,alive:E.check(w).filter(c=>founders.has(c)).length}
 for(const {nests:s} of w.basins){
  const {lifts,placed,finished,kelp,motion}=s
  const data={lifts,placed,finished,searches:kelp.searches,pushes:motion.pushes,...s.tracks}
  for(const [k,v] of Object.entries(data))r[k]=(r[k]??0)+v
 }
 if(travel){
  r.travel=travel
  for(const p of w.basins){
   const {mode,...stats}=p.imagination.travel
   for(const [k,v] of Object.entries({...stats,bumps:p.ledges.bumps,meals:p.navigation.meals})){
    const name='route_'+k
    r[name]=(r[name]??0)+v
   }
  }
 }
 return r
}
module.exports={run}
if(require.main===module){
const dir=process.argv[2]
if(dir==='--one'){
 const i=+process.argv[3]
 console.log(JSON.stringify(run(seeds[i%12],i<12?'tempo':'tracks')))
}else{
 const rows=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./shell-seas.json')
 assert.equal(rows.length,24)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[i%12]);assert.equal(r.mode,i<12?'tempo':'tracks')
  assert(r.alive<=93&&r.finished<=r.placed&&r.placed<=r.lifts)
  if(i>=12)assert(r.hidden===r.searches&&r.extra<=r.hidden&&r.corrections<=r.placed)
  for(const n of Object.values(r).slice(2))assert(Number.isInteger(n)&&n>=0)
 }
 for(const k of Object.keys(rows[12]).slice(2)){
  const a=rows.slice(12).map(r=>r[k]),b=rows.slice(0,12).map(r=>r[k])
  const sum=x=>x.reduce((s,v)=>s+v,0)
  console.log(k,sum(a),...(k in rows[0]?['vs',sum(b),paired(a,b)]:[]))
 }
 if(dir)fs.writeFileSync('shell-seas.json',JSON.stringify(rows,null,1)+'\n')
}
}
