'use strict'
const assert=require('node:assert/strict')
const N=require('./nests'),P=require('./passage'),F=require('./food-web'),{setup}=require('./longevity-study.cjs')
const modes=['pulse','timer','blank'],seeds=Array.from({length:12},(_,i)=>'shell-bank-'+i)
function audit(p){
 const s=p.nests
 assert.equal(s.objects.length,7*s.sites.length)
 assert.equal(s.objects.filter(o=>o.held!=null).length,s.lifts-s.drops)
 assert.equal(p.cells.filter(c=>c.nest.load!=null).length,s.lifts-s.drops)
 for(const [j,o] of s.objects.entries()){
  assert(Number.isFinite(o.x+o.y+o.z)&&o.z>=3&&o.z<=177)
  if(o.bed!=null)assert(o.settled&&o.held==null&&s.sites[o.bed])
  if(o.held==null)continue
  const c=p.cells.find(c=>c.id===o.held)
  assert.equal(c.nest.load,j)
  assert(!o.settled&&o.bed==null)
 }
 assert.equal(s.placed,s.attempts+s.skips)
 assert(s.finished<=s.attempts+(s.policy?.heldWithout??0)&&s.drops>=s.placed+s.spills)
}
function run(seed,mode,wash=false,genome=null,options={}){
 const w=N.enable(F.enable(setup(seed,'long'),{flexible:false}),mode,wash,genome,options)
 if(options.bank)require('./ledges').enableBank(w)
 const initial=new Set(w.basins.flatMap(p=>p.cells.filter(c=>!c.hunter)))
 const error=[0,0,0],builders=new Set(),returns=new Set()
 let adults=0
 for(let t=1;t<=900;t++){
  P.advance(w)
  for(const [i,p] of w.basins.entries()){
   audit(p)
   const e=Math.abs(F.audit(p).error)
   assert(e<1e-5)
   error[i]=Math.max(e,error[i])
   for(const c of p.cells){
    if(c.nest.placed)builders.add(c.id)
    if(c.nest.placed>=2)returns.add(c.id)
    if(c.gen>0&&c.age===180&&!c.hunter)adults++
   }
  }
 }
 const r={seed,mode,builders:builders.size,repeat:returns.size,adults,error,
  alive:w.basins.flatMap(p=>p.cells).filter(c=>initial.has(c)).length}
 r.basins=w.basins.map(({nests:s,cells})=>{
  const {sites,objects,log,...stats}=s
  if(s.tempo){
   const {carry,push,censored}=s.tempo
   stats.pending=cells.filter(c=>c.nest.tempo?.active).length
   assert.equal(s.approach.plans,carry.ended+push.ended+stats.pending+censored)
   assert.equal(push.unseen,s.motion.missed)
  }
  return {...stats,need:sites[0].need,sites:sites.length,carried:s.lifts-s.drops}
 })
 return r
}
if(require.main===module){
 const [, ,i,j]=process.argv
 assert(seeds[i]&&modes[j])
 console.log(JSON.stringify(run(seeds[i],modes[j])))
}
module.exports={run,audit,modes,seeds}
