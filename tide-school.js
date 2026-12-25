'use strict'
// Practice is private and has no reference to an exam or destination sea.
// A student holds station as differently spaced sediment bands pass by.
const TideSchool=(()=>{
 const [Water,V,H,C]=typeof module==='undefined'?[ShoalWater,Visibility,Hydro,Column]:
  ['shoal-water','visibility','hydro','column'].map(k=>require('./'+k))
 function series(base,dark,period,phase,z,sun,start,n){
  const o={x:0,y:0,z},fields=[Water.patch(0,0,phase,period)],sight=[]
  let eye=null
  for(let t=start;t<start+n;t++){
   const light=sun*Math.exp(-z/75)*Water.light(fields,t,o)
   eye=H.receptors(eye,16,light)
   const range=C.reach(eye.contrast,base,dark,Water.opacity(fields,t,o))
   sight.push(Math.min(80,4*Math.floor(range/4)))
  }
  return sight
 }
 function curriculum(base,dark,slow=false){
  return [[62,.37,48,.82],[74,2.06,76,1],[88,4.52,58,.94]].map(([period,phase,z,sun],i)=>({
   seed:(slow?'slow-':'tide-')+'class-'+i,sight:series(base,dark,slow?period*4:period,phase,z,sun,0,112)
  }))
 }
 function train(lessons){
  const m={},counts={scored:0,clearings:0,trendError:0,levelError:0}
  for(const {sight} of lessons){
   for(const range of sight)V.commit(m,V.predict(m.visibility,range),counts,false)
   V.commit(m,null,counts,false)
  }
  // Bound the influence of overlapping practice sequences. Keep at most
  // eight effective samples per context and no recent observations.
  const memory=m.visibility
  for(let i=0;i<memory.total.length;i++)if(memory.total[i]>8){
   memory.yes[i]*=8/memory.total[i];memory.total[i]=8
  }
  return memory
 }
 function lesson(base,dark,slow=false){return train(curriculum(base,dark,slow))}
 function schedule(){
  const test=Array.from({length:12},(_,i)=>{
   const seed='tide-transfer-'+i
   let state=0
   for(const ch of seed)state=(Math.imul(state,31)+ch.charCodeAt(0))>>>0
   const period=59+(Math.imul(state,2654435761)>>>0)%27
   const phase=1.22+.009*(state%11)
   function run(sign){
    const samples=series(96,.5,period,sign*phase,76,1,-4,119)
    return {warmup:samples.slice(0,4),sight:samples.slice(4)}
   }
   return {seed,period,phase,clearing:run(1),clouding:run(-1)}
  })
  return {version:78,units:'visibility radius in pond units, 4-unit bins, cap 80',
   protocol:'Train each fish once in order. Clear recent history between lessons. Clone its learned estimates for each test. Give warmup in order without map or movement. Apply sight[t] before movement t, starting at 0. Never give the controller the schedule, seed, phase or condition.',
   training:curriculum(96,.5),slowTraining:curriculum(96,.5,true),test}
 }
 function enroll(w,mode){
  Water.enable(w)
  for(const p of w.basins)for(const c of p.cells){
   if(c.hunter||mode==='novice')continue
   c.imagine.visibility=mode.startsWith('field')?V.initial():lesson(32+128*c.g[1],c.diving[5],mode==='slowSchool')
   p.imagination.travel.students++
  }
 }
 return {lesson,enroll,schedule,train}
})()
if(typeof module!=='undefined')module.exports=TideSchool
