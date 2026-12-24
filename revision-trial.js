'use strict'

// Prequential test. Each score uses a forecast made 120 ticks before its
// label becomes observable. The old schedule would next bloom at tick 2700.
const RevisionTrial=(()=>{
 const T=typeof module==='undefined'?Temporal:require('./temporal')
 const M=typeof module==='undefined'?MetaClock:require('./metaclock')
 const shift=2400,delay=80,cycles=6,end=shift+delay+cycles*T.period
 const on=t=>t<shift?T.bloom(t):t>=shift+delay&&T.bloom(t-delay)
 const blank=()=>({n:0,fixed:0,adaptive:0})
 function create(seed){
  const p=T.create(seed,true,'adaptive')
  // Share a stationary body, identical sensory stream and neural states.
  // The two forecast heads have independent weights and rule histories.
  for(const c of p.cells){
   c.x=T.east;c.y=T.mid;c.a=0
   c.fixed=structuredClone(c.mind)
  }
  return {seed,t:0,cells:p.cells,windows:Array.from({length:cycles+1},blank)}
 }
 function step(r){
  const t=r.t++,active=on(t),sun=Math.sin(2*Math.PI*t/T.period)
  const window=t>=shift+delay?1+Math.floor((t-shift-delay)/T.period):
   t>=shift-T.period&&t<shift?0:-1
  for(const c of r.cells){
   const wasAsleep=c.asleep,input=T.sense(c,active,sun,[0,0,0])
   c.age++
   T.sleep(c,input,sun)
   const adaptive=c.mind
   const a=M.update(c,active,true,wasAsleep)
   c.mind=c.fixed
   c.mind.x=adaptive.x;c.mind.y=adaptive.y
   const b=M.update(c,active,false,wasAsleep)
   c.mind=adaptive
   if(a.loss!=null&&window>=0){
    const w=r.windows[window]
    w.n++;w.fixed+=b.loss;w.adaptive+=a.loss
   }
   if(!c.asleep){
    c.memory=T.brain(c.g,c.memory,input).state
    if(active)c.trace=input
   }
  }
 }
 function report(r){
  const summary={seed:r.seed,ticks:r.t,swimmers:r.cells.length,attempts:0,accepted:0,fees:0,windows:r.windows}
  for(const c of r.cells){
   summary.attempts+=c.mind.attempts
   summary.accepted+=c.mind.kept
   summary.fees+=c.mind.spent
  }
  return summary
 }
 function run(seed){
  const r=create(seed)
  while(r.t<end)step(r)
  return report(r)
 }
 return {on,create,step,report,run,end}
})()
if(typeof module!=='undefined')module.exports=RevisionTrial
