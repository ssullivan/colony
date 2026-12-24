'use strict'
// Predict the next visual estimate from a remembered estimate, a contact,
// and two looks at the same part of the rim. The teacher is another view.
const Sequence=(()=>{
 const Q=typeof module==='undefined'?Agency:require('./agency')
 const K=typeof module==='undefined'?ShellSchool:require('./shell-school')
 const dot=(x,w)=>x.reduce((n,v,i)=>n+v*w[i],0)
 function features(brain,prior,touch,before,after){
  return [prior,+touch,Q.estimate(brain.eye,before),Q.estimate(brain.eye,after)]
 }
 function step(brain,prior,touch,before,after){
  return Math.max(0,Math.min(32,dot(features(brain,prior,touch,before,after),brain.weights)))
 }
 function train(seed=56321,lessons=96,shuffle=false){
  const eye=K.train(seed,32,true),brain={eye:{w:eye.w.slice()},weights:[0,0,0,0]}
  const state={state:seed^0x7b57a7b1},rand=()=>Q.draw(state)
  const view=n=>K.scene((rand()*4294967296)>>>0,n,rand()<.5?'spread':'pebble')
  const examples=[]
  for(let t=0;t<lessons;t++){
   // A small tray has a covered section and a visible section. A grip
   // deposits one piece in the dark. The final reveal supplies a target.
   const covered=Math.floor(2*rand()),old=Math.floor(3*rand()),now=Math.floor(3*rand())
   const touch=rand()<.5
   const x=features(brain,Q.estimate(eye,view(covered+old)),touch,view(old),view(now))
   examples.push({x,y:Q.estimate(eye,view(covered+now+Number(touch)))})
  }
  const P=brain.weights.map((_,i)=>brain.weights.map((_,j)=>i===j?8:0))
  for(const [t,{x}] of examples.entries()){
   const y=examples[shuffle?(t+Math.floor(lessons/2))%lessons:t].y
   const z=P.map(row=>dot(row,x)),gain=1/(1+dot(z,x)),err=y-dot(brain.weights,x)
   for(let i=0;i<4;i++){
    brain.weights[i]+=z[i]*gain*err
    for(let j=0;j<4;j++)P[i][j]-=z[i]*gain*z[j]
   }
  }
  return brain
 }
 // Render visible coarse spots into the same eye used at school. Only
 // faint silhouettes reach the learner. Two pieces can share one spot.
 function paint(image,i,shape){
  const x=8+8*(i%9),y=8+8*Math.floor(i/9)
  if(shape===1)Q.disc(image,x,y,3)
  else for(let v=-2;v<=2;v++)for(let u=-3;u<=3;u++){
   if(Math.abs(u)+Math.abs(v)<=4)image[(y+v)*Q.side+x+u]=1
  }
 }
 function revisit(brain,m,view,slot,shape,forget){
  const before=Q.retina(),after=Q.retina(),old=forget?null:m.image
  const next=view.map((v,i)=>{
   if(v==null)return old?.[i]??null
   if(old?.[i])paint(before,i,old[i])
   if(v)paint(after,i,v)
   return v
  })
  const prior=forget?0:m.quantity??0
  const amount=step(brain,prior,true,before,after)
  const visible=Q.estimate(brain.eye,after)
  // Tactile feedback marks where the carried piece was set down. It
  // must not appear again as a new arrival on the following visit.
  next[slot]=shape
  m.image=next
  m.quantity=amount
  m.recall={prior,visible,amount}
  return amount
 }
 return {features,step,train,revisit}
})()
if(typeof module!=='undefined')module.exports=Sequence
