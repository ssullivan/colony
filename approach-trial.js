'use strict'
// A reduced level training body. Share the real horizontal drag,
// steering inertia, release distance and shelf impulse.
const ApproachTrial=(()=>{
 const A=typeof module==='undefined'?Approach:require('./approach')
 const B=typeof module==='undefined'?Builder:require('./builder')
 const F=typeof module==='undefined'?Body:require('./body')
 const U=typeof module==='undefined'?Nudge:require('./nudge')
 function run(w,course,record=false){
  const {angle,d,heading,reach,agility,speed,radius,stone}=course
  let x=Math.cos(angle)*d,y=Math.sin(angle)*d,a=angle+Math.PI+heading,rate=0,best=0
  const b={vx:0,vy:0},frames=[]
  let contact=false,delivered=false,error=null,stroke=0,progress=0
  for(;stroke<64;stroke++){
   const co=Math.cos(a),si=Math.sin(a),lip=Math.hypot(x+reach*co,y+reach*si)
   const bearing=Math.atan2(-y,-x)-a,r=Math.hypot(x,y)
   const motor=w?A.act(w,bearing,-a,r,lip,rate,b.vx*co+b.vy*si,stone):
    B.choose([{angle:Math.atan2(Math.sin(bearing),Math.cos(bearing)),d:r,z:0,mouth:lip,vz:0,rim:false,confidence:1}],false)
   if(record)frames.push({x,y,a,ox:0,oy:0})
   if(!motor)break
   best=Math.max(best,Math.exp(-lip/12)*(.7+.3*co))
   if(motor.grip>=0&&lip<=9){
    contact=true;error=Math.acos(Math.max(-1,Math.min(1,co)))
    const o={x:0,y:0,z:60,stone,held:null,bed:null}
    const s={objects:[o],sites:[{x:radius,y:0,z:60,until:0}],motion:{arrived:0,falls:0}}
    U.strike(o,a,motor.thrust)
    for(let j=0;j<44&&o.slide;j++){
     U.advance(s,j,15)
     const gap=Math.hypot(o.x-radius,o.y)
     progress=Math.max(progress,1-gap/radius)
     if(record)frames.push({x,y,a,ox:o.x,oy:o.y,spin:o.spin,pushed:true})
    }
    delivered=o.bed===0
    break
   }
   rate+=.56*(agility*motor.turn-rate)
   a+=rate
   F.coast(b,a,speed*motor.thrust)
   x+=b.vx;y+=b.vy
  }
  const score=best+.75*contact+2*progress+3*delivered-.008*stroke
  return {contact,delivered,error,stroke,score,frames}
 }
 function sample(r){
  return {angle:2*Math.PI*r(),d:18+27*r(),heading:1.6*r()-.8,reach:11+5*r(),
   agility:.13+.28*r(),speed:1.6+2.5*r(),radius:30+8*r(),stone:r()<.15}
 }
 return {run,sample}
})()
if(typeof module!=='undefined')module.exports=ApproachTrial
