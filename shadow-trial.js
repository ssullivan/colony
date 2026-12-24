'use strict'

// At issue both swimmers subtend the same angle. A smaller grazer swims
// proportionally closer. Only the five patches differ on the retina.
const ShadowTrial=(()=>{
 const S=typeof module==='undefined'?Shadows:require('./shadows')
 const I=typeof module==='undefined'?Integrated:require('./integrated')
 const observe=typeof module==='undefined'?peerSight:require('./pond').peerSight
 const range=90
 function tank(fish,patterns=[2,3]){
  const c={x:180,y:100,z:60,a:0,pitch:0,age:14,fly:fish.fly,body:{breath:0,distress:0}}
  const p={predation:true,race:true,memory:true,forecast:true,reinforce:true,field:true,
   cells:[c],patterns,shadows:{mode:'learn'}}
  S.hatch(c)
  return p
 }
 function stage(p,which,hunter,step,growth=1){
  const [c]=p.cells
  const o={id:p.patterns[which],g:[.35],age:220,arms:{power:.5,pattern:.1,style:0},hunter}
  const distance=S.scale(o,hunter)*(42-1.4*step*growth)
  o.x=c.x+Math.cos(p.bearing??.38)*distance;o.y=c.y+Math.sin(p.bearing??.38)*distance;o.z=c.z
  p.cells[1]=o
  const danger=[]
  observe(p,c,range,Array(12).fill(0),null,danger,true)
  const a={meal:-1,turn:0,thrust:.5,dive:0,integration:{sun:p.sun??.12,next:{asleep:false},sky:{hazard:I.hazard(danger[0])}}}
  S.plan(p,c,a,range)
  return a
 }
 function present(p,which,hunter){
  const [c]=p.cells
  S.clearFrame(c)
  for(let i=-2;i<=S.delay;i++){
   const a=stage(p,which,hunter,i)
   S.commit(p,c,a)
   c.age++
  }
  // Leave room between trials. A fresh, unscored view at the last
  // stroke is discarded, and can never provide a second example.
  S.clearFrame(c)
  c.age+=5
  return c.shadow.last
 }
 function train(fish,reverse=false,patterns,backward=false){
  const p=tank(fish,patterns)
  for(const i of backward?[1,0]:[0,1])present(p,i,i===0?!reverse:reverse)
  return p
 }
 function probe(p,which,growth){
  const [c]=p.cells
  // Both tests have the same neutral body. No close alarm is present.
  S.clearFrame(c)
  S.commit(p,c,stage(p,which,false,-2,growth))
  c.age+=2
  const a=stage(p,which,false,0,growth),s=a.shadow
  c.age+=14
  return {safety:s.q.safety,image:s.v,risk:s.level,motion:s.q.risk,dodge:!!s.dodge,turn:a.turn,thrust:a.thrust,code:p.shadows.mode==='shift'?S.forecast(c,s.v,true).code:s.q.code}
 }
 function compare(fish,{swap=false,erase=false,shift=false,growth=1,patterns,backward=false}={}){
  const p=train(fish,false,patterns,backward)
  if(swap)p.cells[0].shadow.weights=train(fish,true,patterns,backward).cells[0].shadow.weights
  if(erase)p.cells[0].shadow.weights=null
  if(shift)p.shadows.mode='shift'
  return [0,1].map(k=>probe(p,k,growth))
 }
 return {tank,stage,present,train,probe,compare}
})()
if(typeof module!=='undefined')module.exports=ShadowTrial
