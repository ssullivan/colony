'use strict'
// Matched one-on-one encounters. Suppress other food in these tanks only.
const {seeds}=require('./century-study.cjs')
const F=require('./frontier'),A=require('./patient'),P=require('./pond'),S=require('./shoal')
const web=require('./food-web'),assert=require('node:assert/strict')
const modes=['previous','fixed','learn']
const starts=[45,60,75],headings=[0,Math.PI/2,Math.PI,-Math.PI/2]
function isolate(pool,c){
 const p=structuredClone({...pool,cells:[c],food:[]}),h=p.cells[0]
 p.web.shoal.fish.length=1
 Object.assign(h,{x:1000,y:340,z:112,a:0,digest:0,surfacing:false})
 Object.assign(h.body,{distress:0,breath:0,pressure:.8})
 return p
}
function run(mode,seed){
 assert(modes.includes(mode)&&seeds.includes(seed))
 const w=A.enable(F.start(seed,'loop'),'learn',mode==='previous'?null:mode)
 const rows=[]
 for(const pool of w.basins)for(const c of pool.cells)if(c.hunter&&c.arms.style===2){
  const b=isolate(pool,c)
  const row={id:c.id,caught:0,drawn:0,bursts:0,updates:0}
  for(const d of starts)for(const a of headings){
   const p=structuredClone(b),h=p.cells[0],s=p.web.shoal.fish[0]
   Object.assign(s,{x:h.x+d,y:h.y,z:h.z-10,a,vz:0,rest:0})
   for(let t=0;t<60&&p.web.shoal.fish.length&&p.cells.includes(h);t++){
    p.food=[]
    P.step(p,undefined,{deposits(){},decision(p,h,a){
     assert(!a.targets.some(o=>o.prey100!=null&&o.prey100!==2))
    }})
   }
   row.caught+=h.diet100.meals[2]
   row.drawn+=+(p.patient.drawn>0)
   row.bursts+=h.patient.bursts
   row.updates+=h.patient.updates
  }
  rows.push(row)
 }
 assert.equal(rows.length,2)
 return {mode,seed,trials:24,rows}
}
// A fixed lamp isolates the silver's response. Hold body, cover, prey
// and total announced energy constant even if a silver swims past.
function lamps(){
 const w=A.enable(F.start('delta','loop'),'learn','learn')
 const c=w.basins.flatMap(p=>p.cells).find(o=>o.patient?.ambush)
 const b=isolate(w.basins.find(p=>p.cells.includes(c)),c)
 const rows=[]
 for(const k of [0,1,2,3]){
  const r={lamp:A.brain.names[k],energy:0,trials:0,drawn:0,close:0}
  for(const d of starts)for(const angle of [-1,0,1])for(const a of headings)for(const phase of [0,2,4,6]){
   const p=structuredClone(b),h=p.cells[0],s=p.web.shoal.fish[0]
   Object.assign(s,{x:h.x+d*Math.cos(angle),y:h.y+d*Math.sin(angle),z:h.z-10,a,vz:0,rest:0})
   h.patient.still=true
   let closest=Infinity
   for(let i=0;i<40;i++){
    p.t++
    h.patient.power=A.brain.display(k,i+phase)
    h.patient.glow=h.patient.power>0
    r.energy+=h.patient.power*.018
    S.step(p,web)
    closest=Math.min(closest,Math.hypot(h.x-s.x,h.y-s.y,h.z-s.z))
   }
   r.trials++;r.drawn+=+(p.patient.drawn>0);r.close+=+(closest<23)
  }
  r.energy=+(r.energy/r.trials).toFixed(3)
  rows.push(r)
 }
 return rows
}
if(require.main===module){
 if(process.argv[2]==='lamps')console.log(JSON.stringify(lamps()))
 else{
  web.bloom=()=>{}
  const step=S.step
  S.step=(p,web)=>{p.food=[];step(p,web)}
  console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 }
}
module.exports={isolate,modes}
