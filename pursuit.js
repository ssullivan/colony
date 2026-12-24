'use strict'

// One visual contact gets authority over the ordinary foraging stroke.
// The controller accepts a rounded view in the body frame. It has no
// particle handle, world coordinates, chemistry, or future trajectory.
const Pursuit=(()=>{
 const names={aim:'Visual pursuit',random:'Scrambled pursuit',blend:'Combined steering'}
 const clamp=x=>Math.min(1,Math.max(-1,x))
 function hatch(c){c.pursuit={ticks:0,bouts:0,active:false,swaps:0}}
 function enable(w,mode='aim'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown pursuit mode')
  for(const p of w.basins){
   if(!p.orchard)throw Error('Pursuit requires the garden world')
   if(p.pursuit)continue
   p.pursuit={since:p.t,mode,ticks:0,bouts:0}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 function view(t){
  const range=4*Math.round(t.dist/4),bearing=Math.round(Math.atan2(t.side,t.front)*16)/16
  const down=4*Math.round(t.z/4)
  return {range,bearing,down,prior:clamp(t.taste??0)}
 }
 function pick(targets,motion){
  let best
  const speed=Math.max(.8,Math.min(4,motion?.speed||2))
  for(let i=0;i<targets.length;i++){
   const t=targets[i]
   if(t.cue||t.route)continue
   const v=view(t)
   const steps=Math.max(v.range/speed,Math.abs(v.down)/1.3)+Math.abs(v.bearing)/.22
   const score=16*v.prior-.18*steps
   if(!best||score>best.score)best={...v,i,score}
  }
  return best
 }
 function motor(v,yaw,change){
  const ahead=Math.sqrt(Math.max(0,v.range**2-v.down**2))*Math.cos(v.bearing)
  return {turn:clamp(3.4*(v.bearing-.95*yaw)),thrust:Math.max(.12,clamp(ahead/18)),
   dive:clamp(v.down/14-.55*change)}
 }
 // Reproducible independent signs per eight-tick block. Use the same
 // magnitude and forward effort, with no consumption of simulation RNG.
 function scramble(cmd,id,age){
  let n=Math.imul(id,0x9e3779b1)^Math.imul(Math.floor(age/8),0x85ebca6b)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  if(n&0x40000)cmd.turn*=-1
  if(n&0x2000)cmd.dive*=-1
 }
 function plan(p,c,a){
  const mode=p.pursuit.mode
  if(mode==='blend'||p.predation&&c.hunter||a.meal>=0||a.route||a.victim||a.rest||
    a.evade||a.alarm||a.relay||a.surfacing||a.contact?.ascent||a.integration.sky.hazard||
    a.integration.next.asleep||c.body.breath>.3||c.body.distress>.12||c.gut.full>=1||
    !a.targets?.length)return
  const selected=pick(a.targets,c.experience?.motion)
  if(!selected)return
  const cmd=motor(selected,c.yawRate,c.body.change)
  if(mode==='random')scramble(cmd,c.id,c.age)
  a.pursuit={...selected,...cmd,priorTurn:a.turn,priorThrust:a.thrust,priorDive:a.dive}
  Object.assign(a,cmd)
  a.behavior=mode==='aim'?'Pursuing visible food':'Scrambled pursuit'
  // Avoid teaching the displaced policy that it chose this stroke.
  delete a.choice;delete a.policy
 }
 function commit(p,c,a){
  const m=c.pursuit,sys=p.pursuit
  if(a.pursuit){
   if(!m.active){m.bouts++;sys.bouts++}
   m.ticks++;sys.ticks++
   if(a.pursuit.i)m.swaps++
   m.last={...a.pursuit,age:c.age,turn:a.turn,thrust:a.thrust,dive:a.dive}
  }
  m.active=!!a.pursuit
 }
 return {enable,hatch,view,pick,motor,scramble,plan,commit,names}
})()
if(typeof module!=='undefined')module.exports=Pursuit
