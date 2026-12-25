'use strict'
// A detached decision. The same contact, pain and approach routines as
// the sea. Only associative state and elapsed time survive each touch.
const ReliabilityTrial=(()=>{
 const [N,P,V]=typeof module==='undefined'?[Anemones,Pain,Reliability]:
  ['anemones','pain','reliability'].map(n=>require('./'+n))
 const action=()=>({integration:{next:{},sky:{}},targets:[],range:100,meal:-1})
 function lane(mode='adaptive'){
  const c={id:1,x:300,y:250,z:50,a:0,pitch:0,roll:0,age:0,yawRate:0,
   body:{breath:0,distress:0,pressure:.44,change:0},nose:{sense:[0,0,0,0]}}
  P.hatch(c);N.hatch(c)
  const p={t:0,plumes:{mode:'local'},pain:{mode:'local'},memory:true,forecast:true,reinforce:true,
   anemones:{mode,sting:[],beds:[],visits:0,stings:0}}
  return {c,p}
 }
 function touch({p,c},kind,harm,age){
  c.age=age-1;c.e=70;p.t=c.age
  for(const k of ['levels','acute','sore'])c.pain[k].fill(0)
  p.anemones.sting=harm?[kind]:[]
  p.anemones.beds=[{kind,x:c.x+6,y:c.y,z:c.z,shut:0}]
  N.contact(p,c,action())
  c.age=age
 }
 function choose({p,c},age,distances=[32,44],side=1,reverse=false){
  const sys=p.anemones
  c.age=p.t=age
  sys.sting=[]
  sys.beds=distances.map((d,kind)=>({kind,x:c.x+.8*d,y:c.y+side*(kind?1:-1)*.6*d,z:c.z,shut:0}))
  if(reverse)sys.beds.reverse()
  const a=action()
  N.plan(p,c,a)
  const m=c.anemone.context.reliability
  return {choice:a.polyp?.kind??null,turn:a.turn??0,risk:distances.map((_,k)=>V.estimate(m,k,age))}
 }
 // Rehearsal concerns two other pigments. Both histories have the
 // same total number of quiet and painful experiences.
 function rehearsal(q,changing,n=12){
  for(let i=0;i<n;i++)touch(q,2+i%2,Boolean(i%2)!==Boolean(changing&&i%4>=2),1+i*50)
 }
 function demo(changing,lesson,delay,control){
  const q=lane()
  rehearsal(q,changing)
  const t=620+delay
  if(lesson==='safe'||lesson==='sting')touch(q,1,lesson==='sting',620)
  else{
   touch(q,0,lesson==='both',620)
   touch(q,1,lesson==='both',t-6)
  }
  const m=q.c.anemone.context.reliability
  if(control==='fixed')m.weights=V.prior.slice()
  if(control==='erase')m.by.fill(null)
  if(control==='swap')[m.by[0],m.by[1]]=[m.by[1],m.by[0]]
  return {...choose(q,t),weights:m.weights.slice(),by:m.by.slice(0,2),age:t}
 }
 return {lane,touch,choose,rehearsal,demo}
})()
if(typeof module!=='undefined')module.exports=ReliabilityTrial
