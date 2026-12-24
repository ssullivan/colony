'use strict'
const O=require('./orchards'),L=require('./ledges'),W=require('./waters'),M=require('./tasting')
const study=require('./tasting-study.cjs')
const seeds=Array.from({length:8},(_,i)=>'lagoon-trail-'+i)
const modes=[...Object.keys(O.names),'random']
function setup(w,mode){
 return O.enable(L.enable(W.enable(M.enable(w))),mode==='random'?'return':mode)
}
function run(seed,mode){
 let founders,w
 // Randomize the direction of the extra steering impulse only. Keep
 // eligibility, sensory input and the thrust. Clip the perturbed commands to motor limits.
 const plan=O.plan
 if(mode==='random'){
  let state=123
  for(const ch of seed)state=Math.imul(state^ch.charCodeAt(0),16777619)
  O.plan=(p,c,a,s)=>{
   const {turn,dive}=a
   plan(p,c,a,s)
   if(!a.orient)return
   state=(Math.imul(1664525,state)+1013904223)>>>0
   const sign=k=>state&k?-1:1
   a.turn=Math.max(-1,Math.min(1,turn+sign(128)*(a.turn-turn)))
   a.dive=Math.max(-1,Math.min(1,dive+sign(256)*(a.dive-dive)))
  }
 }
 let r
 try{r=study.run(seed,mode,{
  setup(world){
   w=setup(world,mode)
   founders=w.basins.flatMap(b=>b.cells.filter(o=>!o.hunter))
  },observe(){}
 })}finally{O.plan=plan}
 const rows=w.basins.flatMap(b=>b.orchard.beds)
 for(const k of ['grown','eaten','shed'])r[k]=rows.reduce((n,b)=>n+b[k],0)
 r.remaining=w.basins.reduce((n,b)=>n+b.food.filter(f=>f.orchard!=null).length,0)
 const measures={voyage:['buds','passed','returns','roundTrips'],foraging:['visits','guided','homing'],rim:['recalls','looks','bumps']}
 for(const [key,list] of Object.entries(measures))for(const k of list){
  r[k]=founders.reduce((n,c)=>n+c[key][k],0)
  r[k+'Fish']=founders.filter(c=>c[key][k]>0).length
 }
 return r
}
if(require.main===module){
 if(process.argv[2])console.log(JSON.stringify(run(process.argv[2],process.argv[3])))
 else{
  const launch=require('node:util').promisify(require('node:child_process').execFile)
  const jobs=seeds.flatMap(seed=>modes.map(mode=>[seed,mode])),rows=[]
  let next=0
  async function worker(){
   while(next<jobs.length){
    const i=next++
    const r=rows[i]=JSON.parse((await launch(process.execPath,[__filename,...jobs[i]])).stdout)
    console.error(r.seed,r.mode,r.buds,r.passed,r.returns,r.roundTrips,r.recallsFish,r.homingFish,r.alive)
   }
  }
  Promise.all(Array.from({length:6},worker)).then(()=>console.log(JSON.stringify({ticks:study.ticks,rows})))
 }
}
module.exports={setup,run,seeds,modes}
