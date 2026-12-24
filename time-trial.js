'use strict'

const TimeTrial=(()=>{
 const T=typeof module==='undefined'?Temporal:require('./temporal')
 const silent=[0,0,0],due=1900,delay=80,end=3645
 const shifted=t=>t>=2380&&T.bloom(t-delay)
 const pulse=t=>t<1600?T.bloom(t):shifted(t)
 // Replay one genome from a standardized body in constant dark. The controller
 // sees the landmarks and actual food, never age, phase, peers or future events.
 function probe(g,{mute=-1,erase=false,trace=false,blind=false}={}){
  const c=T.animal(g,0,T.west,T.mid,0)
  const x=[],returns=[null,null,null,null]
  let early=0,expected=0,old=0,late=0,learned=0,away=0
  for(let t=0;t<end;t++){
   const on=pulse(t),input=T.sense(c,on,0,silent)
   if(blind&&t>=1600)input.fill(0,0,6)
   T.move(c,input,mute,erase)
   if(trace&&t%4===0)x.push(c.x)
   const at=T.near(c,T.east)
   if(at&&on&&t<1600)learned++
   if(!at&&t>=1600&&t<due)away++
   if(!at)continue
   if(t>=due-240&&t<due-200)early++
   if(t>=due-40&&t<due)expected++
   if(t>=3460&&t<3500)old++
   if(t>=3540&&t<3580)late++
   if(t>=2380){
    const i=Math.floor((t-2380)/400)
    if(returns[i]==null)returns[i]=(t-2380)%400
   }
  }
  return {early:early/40,expected:expected/40,anticipation:(expected-early)/40,
   shift:(late-old)/40,returns,learned:learned/260,camped:!away,x}
 }
 // A one-tick food pulse against a no-pulse twin, followed by identical
 // sensory input. Report RMS state separation, including dormant dimensions.
 function retention(g,mute=-1){
  const zero=Array(12).fill(0),cue=zero.slice()
  cue[6]=1
  let a=Array(T.counts[g.type]).fill(0),b=a.slice()
  const points=[]
  for(let i=0;i<=10000;i++){
   a=T.brain(g,a,i?zero:cue,mute).state
   b=T.brain(g,b,zero,mute).state
   if(i===1||i===40||i===400||i===4000||i===10000){
    const rms=Math.sqrt(a.reduce((sum,x,k)=>sum+(x-b[k])**2,0)/a.length)
    points.push({tick:i,rms})
   }
  }
  return points
 }
 function examine(g,mute=-1,blind=false){
  const intact=probe(g,{trace:true,blind})
  const control=probe(g,{trace:true,mute,erase:mute<0,blind})
  return {intact,control,retention:retention(g)}
 }
 function score(cells){
  const groups=T.names.map(()=>({n:0,early:0,due:0,shift:0,camped:0,cleared:0,learned:0}))
  for(const {g} of cells){
   const r=groups[g.type],a=probe(g),b=probe(g,{erase:true})
   r.n++;r.early+=a.early;r.due+=a.expected;r.shift+=a.shift;r.camped+=+a.camped
   r.cleared+=b.anticipation;r.learned+=a.learned
  }
  return groups
 }
 function run(seed,light,ticks){
  const p=T.create(seed,light),founders=score(p.cells)
  for(let i=0;i<ticks&&p.cells.length;i++)T.step(p)
  return {seed,light,t:p.t,founders,living:score(p.cells),stats:p.stats}
 }
 return {probe,retention,examine,score,run,pulse,due,end}
})()
if(typeof module!=='undefined')module.exports=TimeTrial
