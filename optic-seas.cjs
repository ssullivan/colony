'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {start,check}=require('./expanse-check.cjs'),T=require('./passage')
const O=require('./optic'),{paired}=require('./silver-report.cjs')
const modes=['sense','learn']
const seeds=Array.from({length:12},(_,i)=>'visual-sea-'+i)
function run(seed,mode){
 const w=O.enable(start('long',true,seed),mode)
 for(const p of w.basins)p.navigation.outcomes=true
 const founders=new Set(check(w).filter(c=>!c.hunter))
 const stats={seed,mode,strokes:0,learners:0,changed:0,adults:0,effort:0,skinError:0,visualError:0}
 const learned=new Set(),{stroke}=O
 O.stroke=(p,c,a,hit)=>{
  stroke(p,c,a,hit)
  const m=c.hydro.eye
  if(m.samples>=4)learned.add(c.id)
  if(Math.abs((a.requested??a.thrust)-a.thrust)>.01)stats.changed++
  stats.strokes++;stats.effort+=Math.abs(a.thrust)
  // Examiner only. Remove the estimated drift from exactly the same
  // stroke to score its contribution independently of behavior.
  const u=Math.cos(c.a),v=Math.sin(c.a)
  const f=c.body.vx*u+c.body.vy*v-m.forward,s=c.body.vy*u-c.body.vx*v-m.side
  stats.visualError+=Math.hypot(f,s)
  stats.skinError+=Math.hypot(f+m.driftF,s+m.driftS)
 }
 try{
  for(let i=0;i<900;i++){
   T.advance(w)
   for(const p of w.basins)for(const c of p.cells)if(c.age===180&&c.parent!=null)stats.adults++
   if(i%50===0)check(w)
  }
 }finally{O.stroke=stroke}
 stats.learners=learned.size
 stats.alive=check(w).filter(c=>founders.has(c)).length
 stats.meals=w.basins.reduce((n,p)=>n+p.digestion.bites,0)
 stats.harm=w.basins.reduce((n,p)=>n+p.digestion.aversive,0)
 for(const key of ['effort','skinError','visualError'])stats[key]/=stats.strokes
 return stats
}
if(process.argv[2]==='--one'){
 const i=Number(process.argv[3])
 console.log(JSON.stringify(run(seeds[Math.floor(i/2)],modes[i%2])))
}else{
 const dir=process.argv[2]
 const data=dir?Array.from({length:24},(_,i)=>JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))):require('./optic-seas.json')
 assert.equal(data.length,24)
 for(const [i,r] of data.entries()){
  assert.equal(r.seed,seeds[Math.floor(i/2)])
  assert.equal(r.mode,modes[i%2])
  assert(r.alive<=93&&r.meals>=r.harm&&r.strokes>0)
  assert.equal(r.learners===0,r.mode==='sense')
  assert.equal(r.changed===0,r.mode==='sense')
  for(const v of Object.values(r))if(typeof v!=='string')assert(Number.isFinite(v)&&v>=0)
 }
 for(const key of ['learners','changed','strokes','meals','harm','alive','adults','effort','skinError','visualError']){
  const rows=modes.map(m=>data.filter(r=>r.mode===m).map(r=>r[key]))
  console.log(key,rows.map(xs=>xs.reduce((a,b)=>a+b,0)),paired(rows[1],rows[0]))
 }
 if(dir)fs.writeFileSync('optic-seas.json',JSON.stringify(data)+'\n')
}
