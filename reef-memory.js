'use strict'
// One egocentric vector per swimmer. Only rounded visual offsets, angular
// change, attitude and water motion enter this short-term estimate.
const ReefMemory=(()=>{
 const lifetime=40
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
 const round=x=>Math.round(x*128)/128
 function initial(){return {file:null,trust:.75,searches:0,turns:0,returns:0,empty:0,expired:0}}
 function point(view){
  const r=Math.sqrt(Math.max(0,view.range**2-view.down**2))
  return {front:r*Math.cos(view.bearing),side:r*Math.sin(view.bearing),down:view.down}
 }
 function aim(file){
  const {front,side,down}=file
  return {range:Math.hypot(front,side,down),bearing:Math.atan2(side,front),down}
 }
 // Read-only. New sightings replace the prediction. A different patch
 // can fool a fish if it is close to the predicted position.
 function look(m,view,range){
  const f=m?.file
  if(view){
   const p=point(view)
   const error=f?Math.hypot(f.front-p.front,f.side-p.side,f.down-p.down):Infinity
   const match=error<=7+.55*(f?.age||0)
   return {file:{...p,age:0,tries:0,miss:0},event:f?.tries?(match?'return':'other'):null}
  }
  if(!f)return null
  const v=aim(f)
  if(f.age>=lifetime||v.range>112||v.range<6)return {file:null,event:'expired'}
  // A blank view only counts when the prediction is well inside the
  // forward visual field. It might be obscured, so allow several looks.
  const miss=Math.abs(v.bearing)<.92&&v.range+4<range?f.miss+1:0
  if(miss>=3)return {file:null,event:'empty'}
  // Confidence is learned from the fish's own attempts to look again.
  if(f.tries>=Math.round(4+20*m.trust))return {file:null,event:'expired'}
  return {file:{...f,tries:f.tries+1,miss},search:v}
 }
 function orient(v,yaw){
  return {turn:clamp(3.4*(v.bearing-.95*yaw),-1,1),
   thrust:.08+.28*Math.max(0,Math.cos(v.bearing)),dive:clamp(v.down/22,-.5,.5)}
 }
 // Roll and pitch rotate the three pressure channels back into horizontal
 // travel. Rotate the old view by the yaw delta before subtracting travel.
 function advance(f,flow,yaw,pitch,roll){
  const u=Math.cos(round(yaw)),v=Math.sin(round(yaw))
  const cp=Math.cos(round(pitch)),sp=Math.sin(round(pitch))
  const cr=Math.cos(round(roll)),sr=Math.sin(round(roll))
  const [a,b,d]=flow.map(x=>Math.atanh(clamp(round(x),-.97,.97)))
  const h=1.5*d*cr+b*sr
  const front=3*a*cp-h*sp,side=b*cr-1.5*d*sr,down=3*a*sp+h*cp
  return {...f,front:f.front*u+f.side*v-front,side:f.side*u-f.front*v-side,down:f.down-down,age:f.age+1}
 }
 function stroke(m,decision,flow,yaw,pitch,roll,learn){
  if(decision){
   if(decision.search){
    if(!m.file.tries)m.searches++
    m.turns++
   }
   const event=decision.event
   if(event==='return'||event==='empty'){
    if(event==='return')m.returns++
    else m.empty++
    if(learn)m.trust+=.25*(Number(event==='return')-m.trust)
   }
   if(event==='expired')m.expired++
   m.file=decision.file
  }
  // A predator can capture attention during the turn. Keep updating
  // the position, but learn nothing about absence while distracted.
  if(m.file)m.file=m.file.age>=lifetime?null:advance(m.file,flow,yaw,pitch,roll)
 }
 return {lifetime,initial,point,aim,look,orient,advance,stroke}
})()
if(typeof module!=='undefined')module.exports=ReefMemory
