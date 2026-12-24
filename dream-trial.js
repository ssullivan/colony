'use strict'

// Matched exposure during training. The same body and sensory history are
// used for three independently learning heads. Test copies cannot update
// weights, propose changes, or send information back to the training tank.
const DreamTrial=(()=>{
 const T=typeof module==='undefined'?Temporal:require('./temporal')
 const D=typeof module==='undefined'?Dreaming:require('./dreaming')
 const M=typeof module==='undefined'?MetaClock:require('./metaclock')
 const names=['Home before switch','Home after switch','Unseen rhythm','Phase shift','Sensory loss','Memory lesion','New hunter','Combined changes']
 const seeds=['lagoon','kelp','sand']
 const empty=()=>({loss:0,n:0,blooms:0,safe:0,visits:0,delay:0,misses:0,danger:0,ticks:0})
 const trials=()=>D.names.map(()=>({tests:names.map(empty),attempts:0,kept:0,fees:0}))
 const blank=()=>({count:0,groups:trials()})
 const silent=[0,0,0]
 function scene(test,t){
  const novel=test===2||test===7,phase=test===3||test===7
  const period=novel?475:400
  const d=t%period-(phase?160:period-100)
  const hazard=(test===6||test===7)&&d>=-24&&d<18
  const blind=test===4||test===7
  const hint=test===8?d>=-265&&d< -200:d>=-120&&d< -55
  return {on:d>=0&&d<65,hazard,cue:!blind&&hint ? .9:0,
   sun:blind?0:Math.sin(2*Math.PI*t/400),blind}
 }
 function inputs(c,sky,sun){
  const input=T.sense(c,sky.on,sun,silent)
  if(sky.blind)input.fill(0,0,6)
  input[9]=sky.cue;input[10]=+sky.hazard
  return input
 }
 function testCopy(source,i,result){
  const c=T.animal(source.g,0,T.west,T.mid,0)
  // A standardized, awake probe. Keep learned weights and uncertainty,
  // reset dynamic memories and body phase, leave any shadow rule behind.
  c.mind={...source.mind,x:1,y:0,lastBloom:-1,forecast:.16}
  c.mind.until=0
  const pending=[]
  let wasSafe=false,waiting=false
  for(let t=0;t<1200;t++){
   const sky=scene(i,t),safe=sky.on&&!sky.hazard
   c.age++;M.advance(c,sky.sun)
   c.mind.danger=sky.hazard
   if(t%M.interval===0){
    if(pending.length===M.horizon/M.interval){
     result.loss+=(pending.shift()-Number(safe))**2;result.n++
    }
    c.mind.forecast=D.predict(c.mind,D.features(c,sky,sky.sun),c)
    pending.push(c.mind.forecast)
   }
   T.move(c,inputs(c,sky,sky.sun),i===5?0:-1)
   const at=T.near(c,T.east)
   if(safe&&!wasSafe){waiting=true;result.blooms++}
   if(safe){
    result.safe++
    if(at){result.visits++;waiting=false}
    if(waiting)result.delay++
   }else if(wasSafe&&waiting){result.misses++;waiting=false}
   if(sky.hazard&&at)result.danger++
   result.ticks++
   wasSafe=safe
  }
 }
 // A single founder is the unit of pairing. Yield during simulation so the
 // same logic runs in Node, in a browser worker and directly from a file.
 function* train(source,seed,out){
  const c=structuredClone(source)
  c.x=T.east;c.y=T.mid;c.a=0
  const minds=D.names.map(()=>structuredClone(c.mind))
  const calendar=D.tide(seed)
  for(let t=0;t<4800;t++){
   const sky=t<2400?scene(0,t):D.weather(calendar)
   const sun=Math.sin(2*Math.PI*t/400),input=inputs(c,sky,sun)
   const slept=c.asleep
   c.age++;c.mind=minds[0]
   T.sleep(c,input,sun)
   for(let k=0;k<minds.length;k++){
    const m=c.mind=minds[k]
    m.x=minds[0].x;m.y=minds[0].y
    D.update(c,sky,sun,k,slept)
   }
   if(!c.asleep)c.memory=T.brain(c.g,c.memory,input).state
   if(t>=2400)D.advance(calendar)
   if(t===2399)for(let k=0;k<minds.length;k++){
    c.mind=minds[k];testCopy(c,0,out.groups[k].tests[0])
   }
   if(t%240===239)yield
  }
  for(let k=0;k<minds.length;k++){
   c.mind=minds[k]
   const group=out.groups[k]
   group.attempts+=c.mind.attempts;group.kept+=c.mind.kept;group.fees+=c.mind.spent
   for(let i=1;i<names.length;i++){testCopy(c,i,group.tests[i]);yield}
  }
  out.count++
 }
 function* study(seed,n=6){
  const byBrain=T.names.map(()=>blank()),p=T.create(seed,true,'dream')
  for(const c of p.cells.slice(0,n))yield* train(c,seed,byBrain[c.g.type])
  return {...merge(byBrain),byBrain}
 }
 function merge(runs){
  const all=blank()
  for(const r of runs){
   all.count+=r.count
   r.groups.forEach((group,k)=>{
    const target=all.groups[k]
    for(const field of ['attempts','kept','fees'])target[field]+=group[field]
    group.tests.forEach((s,i)=>{
     for(const key in s)target.tests[i][key]+=s[key]
    })
   })
  }
  return all
 }
 return {study,merge,names,seeds,scene,testCopy,inputs,empty}
})()
if(typeof module!=='undefined')module.exports=DreamTrial
