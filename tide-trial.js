'use strict'

// A detached, standardized preparation. Reuse real contact physics,
// withdrawal, sight, memory updates and the final approach decision.
// Only the cue stores carry over between presentations.
const TideTrial=(()=>{
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const R=typeof module==='undefined'?Turnover:require('./turnover')
 const P=typeof module==='undefined'?Pain:require('./pain')
 const modes=['learn','revise','witness']
 const action=()=>({integration:{next:{asleep:false},sky:{}},targets:[],range:95,meal:-1,turn:0,thrust:1,dive:0})
 function prepare(c,x){
  c.x=x;c.y=70;c.z=52;c.a=c.pitch=c.yawRate=0
  c.body.breath=c.body.distress=0;c.e=70
  for(const field of ['acute','sore','levels'])c.pain[field].fill(0)
  c.anemone.bend=0
  delete c.warning
 }
 function tank(source,subject,mode){
  const c=structuredClone(subject),d=structuredClone(subject)
  N.hatch(c);N.hatch(d)
  d.id=-1
  prepare(c,60);prepare(d,100)
  const s={mode:'learn',sting:[0,2],beds:[],visits:0,stings:0}
  const p={t:0,cells:[c,d],plumes:{mode:source.plumes.mode},pain:{mode:'local'},
   memory:true,forecast:true,reinforce:true,anemones:s}
  // A shared history, as in the free-swimming fork. The observer saw a
  // Rose sting, an uneventful Honey touch and an unrelated Ice sting.
  for(const kind of [2,0,1]){
   s.beds=[{x:70,y:70,z:52,kind,shut:0}]
   N.contact(p,c,action())
   prepare(c,60)
  }
  s.mode=mode
  return p
 }
 function group(p,c){
  return {copies:modes.map(mode=>tank(p,c,mode)),reversed:false,log:[]}
 }
 function change(g){
  g.reversed=!g.reversed
  for(const p of g.copies)p.anemones.sting=g.reversed?[1,2]:[0,2]
  g.log=[{change:true,reversed:g.reversed}]
 }
 function probe(p,kind){
  const c=p.cells[0],s=p.anemones
  const x=N.features(c,kind,p.plumes.mode==='blind')
  const risk=N.forecast(s.mode,c.anemone.context,x)
  const a=action()
  N.plan({...p,anemones:{...s,beds:[{x:75,y:70,z:52,kind,shut:0}]}},c,a)
  return {risk,visit:!!a.polyp}
 }
 function present(g,kind,social,hidden=false,incidental=false){
  let flinch=false
  for(const p of g.copies){
   const [c,d]=p.cells,s=p.anemones
   const actor=social?d:c
   prepare(c,60);prepare(d,100)
   p.t++
   s.beds=[{x:actor.x+10,y:70,z:52,kind,shut:0}]
   const first=action()
   N.contact(p,actor,first)
   if(incidental&&social)P.pulse(actor,2,.9)
   c.age++;d.age++
   R.finish(p,new Map([[c,action()],[d,action()]]),N)
   p.t++
   c.age++;d.age++
   P.tick(actor)
   const next=action()
   P.reflex(next,P.sense(p,actor))
   flinch=!!next.withdraw
   if(social&&hidden)c.a=Math.PI
   R.finish(p,new Map([[actor,next],[social?c:d,action()]]),N)
   prepare(c,60);prepare(d,100)
  }
  const event={kind,social,hidden:social&&hidden,flinch}
  g.log.unshift(event)
  if(g.log.length>8)g.log.length=8
  return event
 }
 return {tank,group,change,probe,present,modes}
})()
if(typeof module!=='undefined')module.exports=TideTrial
