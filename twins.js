'use strict'

// A tethered preparation. Clamp odor receptors, hold posture and energy,
// and run the real awake brain. No training target is passed to decide().
const Twins=(()=>{
 const P=typeof module==='undefined'?{decide,remember}:require('./pond')
 const I=typeof module==='undefined'?Integrated:require('./integrated')
 const W=typeof module==='undefined'?Warning:require('./warning')
 const N=typeof module==='undefined'?Pain:require('./pain')
 const B=typeof module==='undefined'?Body:require('./body')
 const odors=[[.875,.125,.25,.5],[.125,.875,.25,.5],[.125,.125,.875,.25]]
 const cuts={intact:'Intact',ssm:'Erase SSM',dream:'Erase replay',episode:'Erase events',odor:'Erase scent links',
  both:'Erase events + links',all:'Erase all five stores',transfer:'Transfer events + links'}
 function chamber(pool){
  return {...pool,cells:[],food:[],predation:false,signals:false,memory:true,reinforce:true,forecast:true,
   integrated:{...pool.integrated},frozen:false,routes:false,plumes:{...pool.plumes,mode:'cautious'},
   orchard:{...pool.orchard,mode:'quiet'},pain:{mode:'local'},warning:{mode:'mix'}}
 }
 function prepare(fish){
  const c=structuredClone(fish)
  Object.assign(c,{x:74,y:74,z:40,a:0,vz:0,yawRate:0,pitch:0,air:1,e:80,surfacing:false})
  Object.assign(c.body,{distress:0,change:0,pressure:B.pressure(40),hunger:.4,breath:0,vx:0,vy:0})
  Object.assign(c.temporal,{asleep:false,left:0,pressure:0})
  c.gut.nausea=c.gut.full=0
  c.rim.back=0
  c.imagine.active=null
  c.pain.acute.fill(0);c.pain.levels.fill(0);c.pain.sore.fill(0)
  W.hatch(c)
  return c
 }
 function train(pool,fish,side,paired,first,delay){
  const p=chamber(pool),c=prepare(fish)
  p.cells=[c]
  for(let t=0;t<24+delay;t++){
   p.t++;c.age++
   const label=t<4?first:t>=20&&t<24?1-first:2
   c.nose.sense=odors[label].slice()
   c.temporal.pressure=0
   N.tick(c)
   const a=P.decide(p,c)
   I.commit(p,c,a);P.remember(c,a)
   if((t===3||t===23)&&label===paired)N.strike(c,0,side,0,2.25)
   W.commit(p,c,a)
   c.e=80
  }
  // Equalize physical aftereffects in all copies before recall.
  c.pain.acute.fill(0);c.pain.levels.fill(0);c.pain.sore.fill(0)
  c.temporal.pressure=0
  return c
 }
 function cut(c,lesion,source){
  const t=c.temporal,m=c.warning.context
  if(lesion==='ssm'||lesion==='all')t.memory.fill(0,16,48)
  if(lesion==='dream'||lesion==='all')(typeof module==='undefined'?Dreaming:require('./dreaming')).reset(t.mind)
  if(['episode','both','all'].includes(lesion))m.events=[]
  if(['odor','both','all'].includes(lesion))m.links=[]
  if(lesion==='all'){m.errors=[[0,0,0],[0,0,0]];m.fit=[[0,0],[0,0]]}
  if(lesion==='transfer'){
   m.events=structuredClone(source.warning.context.events)
   m.links=structuredClone(source.warning.context.links)
  }
 }
 function probe(pool,c,odor,mode){
  const p=chamber(pool)
  p.frozen=true;p.warning.mode=mode
  p.cells=[c]
  c.nose.sense=odors[odor].slice()
  const a=P.decide(p,c)
  if(a.withdraw||a.hurt||a.integration.next.asleep||a.warning?.cue?.some(Boolean))throw Error('Unsafe test water')
  return {turn:a.turn,dive:a.dive,thrust:a.thrust,risk:a.warning?.peak||0,gate:a.warning?.gate}
 }
 function compare(pool,fish,{side=-1,first=0,delay=160,mode='mix'}={}){
  if(fish.temporal.g.type!==4)throw Error('Choose a hybrid brain')
  const copies=[0,-1,1].map(label=>train(pool,fish,side,label,first,delay))
  const rows={}
  for(const lesion of Object.keys(cuts)){
   rows[lesion]=copies.map((twin,i)=>{
    const c=structuredClone(lesion==='transfer'&&i===0?copies[1]:twin)
    if(lesion!=='transfer'||!i)cut(c,lesion,copies[0])
    return [0,1].map(k=>probe(pool,c,k,mode))
   })
  }
  return {rows,side,first,delay,mode,episodes:copies.map(c=>c.temporal.mind.dream.input.length)}
 }
 return {compare,probe,train,cut,cuts,odors}
})()
if(typeof module!=='undefined')module.exports=Twins
