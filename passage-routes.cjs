'use strict'
// The examiner sees the actual rocks. The animal only sees its usual cues.
const assert=require('node:assert/strict'),fs=require('node:fs')
const {start,check}=require('./expanse-check.cjs'),T=require('./passage')
const M=require('./places'),H=require('./habitat'),O=require('./optic')
const modes=['direct','trail']
const seeds=Array.from({length:12},(_,i)=>'backtrack-'+i)
function run(seed,mode){
 const w=O.enable(start('long',true,seed),'split')
 for(const p of w.basins){
  p.navigation.outcomes=true
  if(mode==='trail')p.navigation.trail=true
 }
 const founders=new Set(check(w).filter(c=>!c.hunter))
 const s={seed,mode,strokes:0,meals:0,blocked:0,arch:0,near:0,opening:0,guided:0,used:0,adults:0}
 const {recall,update}=M
 const users=new Set()
 M.recall=(p,c,view,hunger)=>{
  const route=recall(p,c,view,hunger)
  if(route?.kind==='meal'){
   const u=Math.cos(c.a),v=Math.sin(c.a)
   const dx=route.front*u-route.side*v,dy=route.front*v+route.side*u
   s.meals++
   if(H.blocked(c,dx,dy,dx*dx+dy*dy,route.vertical,p.ledges))s.blocked++
   if(H.ledges.blocked(p.ledges,c,dx,dy,route.vertical))s.arch++
  }
  return route
 }
 M.update=(p,c,a,h)=>{
  s.strokes++
  if(a.face?.near){
   s.near++
   if(a.face.offset!=null)s.opening++
  }
  if(a.backtrack){s.guided++;users.add(c.id)}
  update(p,c,a,h)
 }
 try{
  for(let i=0;i<900;i++){
   T.advance(w)
   for(const p of w.basins)for(const c of p.cells)if(c.age===180&&c.parent!=null)s.adults++
   if(i%100===0)check(w)
  }
 }finally{M.recall=recall;M.update=update}
 s.used=users.size
 s.alive=check(w).filter(c=>founders.has(c)).length
 for(const [key,read] of Object.entries({bumps:p=>p.ledges.bumps,bites:p=>p.digestion.bites,harm:p=>p.digestion.aversive}))
  s[key]=w.basins.reduce((n,p)=>n+read(p),0)
 return s
}
if(process.argv[2]==='--one'){
 const i=+process.argv[3]
 console.log(JSON.stringify(run(seeds[Math.floor(i/2)],modes[i%2])))
}else{
 const dir=process.argv[2]
 const rows=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./passage-routes.json')
 const {paired}=require('./silver-report.cjs')
 assert.equal(rows.length,24)
 for(const [i,r] of rows.entries()){
  assert.equal(r.seed,seeds[Math.floor(i/2)]);assert.equal(r.mode,modes[i%2])
  assert(r.meals>=r.blocked&&r.blocked>=r.arch&&r.strokes>=r.meals&&r.alive<=93)
  if(r.mode==='direct')assert.equal(r.guided,0)
 }
 for(const k of Object.keys(rows[0]).slice(2)){
  const v=modes.map(m=>rows.filter(r=>r.mode===m).map(r=>r[k]))
  console.log(k,v.map(xs=>xs.reduce((a,b)=>a+b,0)),paired(v[1],v[0]))
 }
 if(dir)fs.writeFileSync('passage-routes.json',JSON.stringify(rows)+'\n')
}
