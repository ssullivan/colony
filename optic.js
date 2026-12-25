'use strict'
// A window of self-motion in the swimmer's rotating frame. Only quantized
// views, filtered pressure on the skin, attitude and motor commands enter.
const Optic=(()=>{
 const span=12
 const clip=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
 const round=x=>Math.round(128*x)/128
 function hatch(){
  return {window:null,reference:0,response:0,samples:0,missed:0,
   driftF:0,driftS:0,forward:0,side:0,down:0,last:null}
 }
 function enable(w,mode='learn'){
  if(!['learn','sense'].includes(mode))throw Error('Unknown visual response')
  for(const p of w.basins){
   if(!p.hydro||!p.navigation)throw Error('Visual calibration needs moving water and place memory')
   if(p.hydro.optic)continue
   p.hydro.optic=mode
   for(const c of p.cells)c.hydro.eye=hatch()
  }
  return w
 }
 function cross(m){
  m.window=null
  m.driftF=m.driftS=0
 }
 function gain(m){
  return m.samples<4?1:clip(m.reference/Math.max(.5,m.response),.72,1.45)
 }
 function command(m,thrust){
  return thrust>0?Math.min(1,thrust*gain(m)):thrust
 }
 function plan(p,c,a){
  if(!p.memory||p.hydro.optic!=='learn'||a.rest||a.evade||a.surfacing||a.withdraw||
     a.integration?.next.asleep||a.integration?.sky.hazard||a.hurt?.severity>.4||c.body.breath>.55)return
  a.requested=a.thrust
  a.thrust=command(c.hydro.eye,a.thrust)
 }
 // Subtract two views in a common frame. Kelp shapes repeat. Reject
 // ambiguous matches and large jumps, then pool reliable displacements.
 function match(w,view){
  let f=0,s=0,n=0
  for(const a of w.anchors){
   let first=36**2,second=Infinity,seen=null
   for(const b of view){
    if(a.kind!==b.kind)continue
    const error=(a.front-b.front-w.f)**2+(a.side-b.side-w.s)**2
    if(error<first){second=first;first=error;seen=b}
    else if(error<second)second=error
   }
   if(!seen||first+100>=second)continue
   f+=a.front-seen.front;s+=a.side-seen.side;n++
  }
  return n?{f:f/n,s:s/n}:null
 }
 function observe(m,w,view,learn){
  const seen=match(w,view)
  if(!seen){m.missed++;return}
  const df=(seen.f-w.f)/span,ds=(seen.s-w.s)/span
  m.driftF+=.35*(clip(df,-1,1)-m.driftF)
  m.driftS+=.35*(clip(ds,-1,1)-m.driftS)
  const power=w.driveF**2+w.driveS**2
  if(!learn||power<16||w.reverse||w.strain)return
  const measured=clip((seen.f*w.driveF+seen.s*w.driveS)/power,.45,6)
  // A slow reference and a fast prediction adapt from different spans
  // of this individual's own experience. There is no ideal speed label.
  m.samples++
  const prior=m.response
  m.response+=(measured-prior)*(m.samples<=4?1/m.samples:.31)
  m.reference+=(measured-m.reference)*(m.samples<=4?1/m.samples:.012)
  m.last={measured,prior,travel:Math.hypot(seen.f,seen.s),effort:Math.sqrt(power)}
 }
 function rotate(o,u,v){
  const f=o.front
  o.front=f*u+o.side*v;o.side=o.side*u-f*v
 }
 function advance(m,view,flow,pitch,roll,yaw,thrust,learn){
  const u=Math.cos(round(yaw)),v=Math.sin(round(yaw))
  const cp=Math.cos(round(pitch)),sp=Math.sin(round(pitch))
  const cr=Math.cos(round(roll)),sr=Math.sin(round(roll))
  const slip=flow.map(x=>Math.atanh(clip(round(x),-.97,.97)))
  const axial=3*slip[0],normal=1.5*slip[2]
  const down=normal*cr+slip[1]*sr
  const front=axial*cp-down*sp,side=slip[1]*cr-normal*sr
  if(!view)m.window=null
  if(m.window?.n===span){
   observe(m,m.window,view,learn)
   m.window=null
  }
  if(!m.window&&view?.length){
   m.window={n:0,anchors:view.slice(0,3).map(({kind,front,side})=>({kind,front,side})),
    f:0,s:0,driveF:0,driveS:0,reverse:false,strain:false}
  }
  const w=m.window
  if(w){
   for(const a of w.anchors)rotate(a,u,v)
   const f=w.f,d=w.driveF
   w.f=f*u+w.s*v+front;w.s=w.s*u-f*v+side
   w.driveF=d*u+w.driveS*v+thrust*cp;w.driveS=w.driveS*u-d*v
   if(thrust<0)w.reverse=true
   if(!learn)w.strain=true
   w.n++
  }
  const f=m.driftF
  m.driftF=.982*(u*f+v*m.driftS);m.driftS=.982*(u*m.driftS-v*f)
  m.forward=round(front+m.driftF);m.side=round(side+m.driftS)
  m.down=round(axial*sp+down*cp)
 }
 function stroke(p,c,a,hit){
  const h=c.hydro
  if(!p.memory)h.eye=hatch()
  const m=h.eye
  const view=p.memory&&p.navigation.mode==='landmarks'&&!hit&&!a.rest?a.view:null
  advance(m,view,h.flow,c.pitch,c.roll||0,c.yawRate,a.thrust,
   p.hydro.optic==='learn'&&p.reinforce&&!p.frozen&&!a.evade&&!a.surfacing&&!a.withdraw)
  const u=Math.cos(c.a),v=Math.sin(c.a)
  a.motionCue={dx:m.forward*u-m.side*v,dy:m.forward*v+m.side*u,dz:m.down,yaw:round(c.yawRate)}
 }
 return {span,hatch,enable,cross,gain,command,plan,match,advance,stroke}
})()
if(typeof module!=='undefined')module.exports=Optic
