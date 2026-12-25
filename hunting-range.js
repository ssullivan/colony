'use strict'

// One burst in open water. Use the real tactic selection, motor blend,
// yaw lag, hydrodynamic integrator and contact radius. The rest of the
// controller is clamped to a forward cruise so only hunting weights vary.
const HuntingRange=(()=>{
 const web=typeof module==='undefined'
 const H=web?Hunt:require('./hunter-learning'),B=web?Arms:require('./arms'),D=web?Hydro:require('./hydro')
 function run(model,weights,course,mode='fixed',start=1){
  const c={id:model.id,hunter:true,arms:{...model.arms},a:0,yawRate:0,x:0,y:0,z:50,
   nose:{sense:[.2,.2]},body:{pressure:.43,hunger:.6,breath:.08,distress:0},
   hydro:{skin:{light:.5},eye:{}},hunt90:{w:structuredClone(weights),pending:null,eye:null,updates:0,aims:0}}
  const p={cells:[c],memory:true,reinforce:true,predation:true,social:{},pain:{mode:'local'},t:0}
  H.enable({basins:[p]},mode)
  const {distance=32,cross=2,down=0,current=0,approach=0}=course
  const prey=t=>({x:distance+approach*t,y:cross*t,z:50+down*t})
  function see(o){
   const u=Math.cos(c.a),s=Math.sin(c.a),x=o.x-c.x,y=o.y-c.y,z=o.z-c.z,dist=Math.hypot(x,y,z)
   return {dist,x,y,z,front:(x*u+y*s)/dist,side:(y*u-x*s)/dist}
  }
  // One prior sighting while hovering. Only rounded retinal measurements
  // enter the learner. Each test starts with no earlier pending episode.
  c.hunt90.eye={expected:H.sight(see(prey(-1))),speed:[0,0,0]}
  const flow={x:0,y:current,z:0}
  let v={x:0,y:0,z:0}
  const samples=[]
  for(let i=0;i<=H.burst;i++){
   p.t=start+i
   const o=prey(i),target=see(o)
   const a={ready90:true,sight90:H.sight(target),victim:target.dist<16,targets:[target],
    range:95,integration:{next:{asleep:false}},hidden:[0,0],thrust:.64,dive:0,turn:0}
   B.act(p,c,a)
   const h=a.hunt90
   samples.push({x:c.x,y:c.y,z:c.z,prey:o,distance:target.dist,kind:h.kind,turn:a.turn,
    dive:a.dive,correction:h.correction||[0,0],values:h.value})
   if(a.victim)a.catch90='landed'
   else if(i<H.burst){
    c.yawRate+=.56*((.055+.38*model.g[2])*a.turn-c.yawRate)
    c.a+=c.yawRate
    const speed=(1.25+3*model.g[0])*1.24*a.thrust*(a.stride??1)
    v=D.integrate(v,flow,c.a,0,0,speed,a.dive*(.55+1.35*model.diving[3]),0)
    c.x+=v.x;c.y+=v.y;c.z+=v.z
    const q=x=>Math.round(x*4)/4
    c.hydro.eye={forward:q(v.axial),side:q(v.lateral),down:q(v.normal)}
    a.motionCue={yaw:Math.round(c.yawRate*64)/64}
   }
   H.finish(p,c,a)
   if(a.victim||H.events(p).length)break
  }
  const event=H.events(p)[0]
  return {samples,event,weights:c.hunt90.w,kind:samples[0].kind,hit:event?.outcome==='landed',
   gap:Math.min(...samples.map(s=>s.distance)),steps:samples.length-1}
 }
 function teach(c,side=1,n=3,mode='learn'){
  const events=[]
  let w=H.blank()
  for(let i=0;i<n;i++){
   const r=run(c,w,{distance:39,cross:3*side,approach:1},mode,13+i*17)
   events.push(r.event);w=r.weights
  }
  return {events,w}
 }
 function twins(c,side,speed,n,part='both',mode='learn'){
  const {events,w}=teach(c,side,n,mode)
  const blank=H.blank()
  const course={distance:31,cross:speed,approach:-1,current:.35}
  const probe=weights=>run(c,weights,course,'fixed',291)
  return {events,course,frozen:probe(blank),learned:probe(w),
   transfer:probe({...(part==='aim'?blank:w),aim:part==='value'?blank.aim:w.aim})}
 }
 return {run,teach,twins}
})()
if(typeof module!=='undefined')module.exports=HuntingRange
