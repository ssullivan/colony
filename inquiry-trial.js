'use strict'

// A shallow, still-water choice with matched initial poses and memories.
// Use the pond's planar motion and actual contact. Stop at the first touch.
const InquiryTrial=(()=>{
 const F=typeof module==='undefined'?FinTrial:require('./dialect-trial')
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const Q=typeof module==='undefined'?Inquiry:require('./inquiry')
 const propel=typeof module==='undefined'?move:require('./pond').move
 function prepare(source,fish,mode,shift=false){
  const p=F.train(source,fish,1,false),[c]=p.cells,s=p.anemones
  Q.enable({basins:[p]},mode)
  c.body.vx=c.body.vy=c.body.change=0
  c.body.hunger=.4
  s.sting=shift?[2,3]:[0,2]
  s.beds=[{x:108,y:49,z:52,kind:0,shut:0},{x:79,y:95,z:52,kind:1,shut:0}]
  return p
 }
 const action=()=>({integration:{next:{asleep:false},sky:{}},targets:[],range:95,meal:-1,turn:0,thrust:0,dive:0})
 function run(source,fish,mode,shift=false){
  const p=prepare(source,fish,mode,shift),[c]=p.cells,s=p.anemones
  const point=()=>[c.x,c.y,c.a],path=[point()],start=c.e
  for(let i=0;i<Q.budget&&!c.anemone.visits;i++){
   p.t++
   const a=action()
   N.plan(p,c,a)
   propel(c,a,p)
   N.contact(p,c,a)
   c.age++
   path.push(point())
  }
  const kind=s.beds.find(o=>o.shut)?.kind
  const {stings,taps,context}=c.anemone
  const pulse=Math.max(...c.pain.levels.slice(0,6))
  // Give the pupil a fresh posture at the test station, keeping its
  // associations. A new fan tail holds a harmless startle beside Ice.
  c.x=50;c.y=70;c.a=0
  s.fins.inquiry='passive'
  const next=F.test(p,1,'local',true)
  return {path,beds:s.beds,kind,stings,tap:!!taps,pulse,energy:c.e-start,
   answered:!!context.query?.last?.answered,next}
 }
 return {prepare,action,run}
})()
if(typeof module!=='undefined')module.exports=InquiryTrial
