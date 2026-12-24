'use strict'
const T=require('./temporal'),D=require('./dreaming'),L=require('./dream-trial')
const seeds=['dune','moss','fjord','alder','rain','cliff'],tests=[...L.names.slice(2),'Misleading cue']
const results=[]
for(const seed of seeds){
 const p=D.calibrate(T.create(seed,true,'dream'))
 const scores=()=>tests.map(()=>L.empty())
 const original=scores(),calibrated=scores(),travel=scores(),planner=scores()
 for(const c of p.cells){
  c.x=T.east;c.y=T.mid;c.a=0
  const tide=D.tide(seed)
  for(let t=0;t<4800;t++){
   const sky=t<2400?L.scene(0,t):D.weather(tide)
   const sun=Math.sin(2*Math.PI*t/400),input=L.inputs(c,sky,sun)
   const slept=c.asleep
   c.age++;T.sleep(c,input,sun)
   D.update(c,sky,sun,2,slept)
   if(!c.asleep)c.memory=T.brain(c.g,c.memory,input).state
   if(t>=2400)D.advance(tide)
  }
  // Exact matched ablation: same genome, neural weights and training history.
  const control={...c,mind:{...c.mind,cal:null}}
  tests.forEach((_,i)=>{
   L.testCopy(control,i+2,original[i])
   L.testCopy(c,i+2,calibrated[i])
   L.testCopy({...control,mind:{...control.mind,plan:true}},i+2,travel[i])
   L.testCopy({...c,mind:{...c.mind,plan:true}},i+2,planner[i])
  })
 }
 results.push({seed,original,calibrated,travel,planner})
 console.error(seed,...[original,calibrated].map(a=>a.reduce((n,t)=>n+t.loss,0)/a.reduce((n,t)=>n+t.n,0)))
}
console.log(JSON.stringify({tests,foundersPerSeed:36,results},null,2))
