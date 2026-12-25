'use strict'

// The same rectangular solids drive collisions, occlusion and rendering.
// X and Y wrap in open water. Both walls are well away from the seams.
const Ledges=(()=>{
 const relief=typeof module==='undefined'?Relief:require('./relief')
 const nociception=typeof module==='undefined'?(typeof Pain==='undefined'?null:Pain):require('./pain')
 const half=13,span=106,lip=18,top=17,opening=83
 function layout(seed,reach=false){
  let n=0
  for(const ch of seed)n=(Math.imul(n,31)+ch.charCodeAt(0))>>>0
  const gaps=n&1?[52,98]:[98,52]
  const sites=reach?[[426,216],[524,506]]:[[378,210],[594,524]]
  return sites.map(([x,y],i)=>{
   const z=gaps[i],boxes=[[top,z-lip],[z+lip,180]].map(([low,high])=>
    [x-half,x+half,y-span,y+span,low,high])
   for(const side of [-1,1])boxes.push([x-half,x+half,y+(side<0?-span:opening),
    y+(side<0?-opening:span),z-lip,z+lip])
   return {x,y,z,band:i,boxes}
  })
 }
 function hatch(c,parent){
  let n=Math.imul(0x9e3779b1,c.id)
  const draw=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
  // Two inherited readouts. Keep body motion and experience private.
  const genes=[1.3,-.28,.25,0,0,0, 2.6,1.3,2.25,-1.25,0,0].map((w,i)=>
   Math.max(-3,Math.min(3,(parent?.rim.genes[i]??w)+(parent ? .12 : .32)*(draw()-draw()))))
  c.rim={memory:[null,null],looks:0,recalls:0,bumps:0,genes,back:0,reverse:0,doubt:[0,0]}
  c.pitch=0;c.yawRate=0
  if(parent?.bank)hatchBank(c,parent)
 }
 function hatchBank(c,parent){
  let state=Math.imul(c.id,0x1b873593)>>>0
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const genes=Array.from({length:7},(_,j)=>{
   const base=parent?parent.bank.genes[j]:0
   return Math.max(-3,Math.min(3,base+(parent ? .16 : 1.25)*(draw()-draw())))
  })
  c.bank={genes,rate:0}
  c.roll=0
 }
 function enableBank(w){
  for(const p of w.basins){
   if(!p.ledges)throw Error('Banking needs the column motor')
   for(const c of p.cells)if(!c.bank)hatchBank(c)
   p.ledges.bank=true
  }
  return w
 }
 function enable(w,mode='recall',varied=false,eroded=false){
  for(const p of w.basins){
   if(p.ledges)continue
   p.ledges={walls:layout(p.seed,p.basin?.i===2),mode,since:p.t,bumps:0,looks:0,recalls:0,reverse:0}
   if(varied)p.ledges.relief=relief.layout(p.basin.i,varied==='fork'?p.seed:null)
   if(eroded&&p.ledges.relief)erode(p.ledges)
   for(const c of p.cells){hatch(c);resolve(p.ledges,c,7)}
   for(const f of p.food)resolve(p.ledges,f,3)
  }
  return w
 }
 // Arches in new basins use the existing ellipsoid primitives. Keep the
 // centre of each passage for the sensory landmark and orchard clocks.
 function erode(sys){
  for(const w of sys.walls){
   const {x,y,z}=w
   if(w.eroded)continue
   w.eroded=true;w.boxes=[]
   const sill=180-z-lip
   sys.relief.forms.push([x,y,180,27,111,sill],
    [x-2,y-88,180,22,33,172-z*.24],[x+3,y+87,180,23,30,176-z*.26],
    [x,y,z-31,19,105,13],[x+1,y-18,z-40,15,67,9])
  }
 }
 // Slab intersection on the actual sight segment, including vertical rays.
 function blocked(sys,o,dx,dy,dz){
  if(sys.relief&&relief.blocked(sys.relief,o,dx,dy,dz))return true
  for(const wall of sys.walls){
   if(Math.abs(o.x-wall.x)>half+Math.abs(dx)||Math.abs(o.y-wall.y)>span+Math.abs(dy))continue
   for(const box of wall.boxes){
    let enter=0,leave=1
    for(let j=0;j<3;j++){
     const x=j===0?o.x:j===1?o.y:o.z,v=j===0?dx:j===1?dy:dz
     const a=box[j*2]-x,b=box[j*2+1]-x
     if(!v){if(a>0||b<0){leave=-1;break}}
     else{
      enter=Math.max(enter,(v>0?a:b)/v)
      leave=Math.min(leave,(v>0?b:a)/v)
     }
    }
    if(enter<=leave)return true
   }
  }
  return false
 }
 // Travel in one physics step is shorter than the thinnest solid.
 // Project to the nearest face, retaining momentum along the wall.
 function resolve(sys,o,r){
  const bumped=sys.relief&&relief.resolve(sys.relief,o,r,nociception)
  for(const wall of sys.walls){
   if(wall.eroded)continue
   if(Math.abs(o.x-wall.x)>=half+r||Math.abs(o.y-wall.y)>=span+r)continue
   const dx=o.x-wall.x,dy=o.y-wall.y,dz=o.z-wall.z
   const freeY=opening-r,freeZ=lip-r
   if(o.z<=top-r||Math.abs(dy)<=freeY&&Math.abs(dz)<=freeZ)continue
   const old=o.pain?{x:o.x,y:o.y,z:o.z,vx:o.body.vx,vy:o.body.vy,vz:o.vz}:null
   // Find the closest legal point on the outside or inside the arch.
   // Use the union of all slabs so internal seams cannot trap a body.
   const x=half+r-Math.abs(dx),y=span+r-Math.abs(dy),up=o.z-top+r
   const sy=Math.max(0,Math.abs(dy)-freeY),sz=Math.max(0,Math.abs(dz)-freeZ)
   if(sy*sy+sz*sz<Math.min(x,y,up)**2){
    if(sy){o.y=wall.y+Math.sign(dy)*freeY;if(o.body)o.body.vy=0}
    if(sz){o.z=wall.z+Math.sign(dz)*freeZ;if(o.body)o.vz=0}
   }else if(up<=x&&up<=y){o.z=top-r;if(o.body)o.vz=0}
   else if(x<=y){o.x=wall.x+(dx>=0?1:-1)*(half+r);if(o.body)o.body.vx=0}
   else{o.y=wall.y+(dy>=0?1:-1)*(span+r);if(o.body)o.body.vy=0}
   if(old)nociception.wall(o,old)
   return true
  }
  return !!bumped
 }
 // The band on the face is visible further away than the dim lip.
 // This is the only function the pilot uses with access to geometry.
 function sense(sys,c,range){
  const heading=Math.cos(c.a)
  if(Math.abs(heading)<.36)return
  for(const w of sys.walls){
   const dx=w.x-c.x,d=dx/heading
   if(d< -half||d>Math.min(96,range+half)||Math.abs(c.y+Math.max(0,d)*Math.sin(c.a)-w.y)>opening-7)continue
   if(c.z<top-5)continue
   const dz=w.z-c.z
   if(sys.relief&&relief.blocked(sys.relief,c,dx,Math.tan(c.a)*dx,0))continue
   const edge=Math.abs(dz)<=25&&Math.hypot(Math.max(0,d-half),dz)<=Math.min(36,range)
   return {band:w.band,offset:edge?4*Math.round(dz/4):null,near:d<half+14}
  }
 }
 function steer(m,b,v,a,use){
  if(!v)return
  const known=use&&!m.doubt[v.band]?m.memory[v.band]:null
  const seen=v.offset!=null
  if(!seen&&known==null){
   if(v.near)a.dive=b.pressure>.59?-.9:.9
   return
  }
  const error=seen?v.offset:145*(known-b.pressure)
  a.dive=Math.tanh(.145*error-.52*b.change)
  if(v.near&&Math.abs(error)>8)a.thrust=Math.min(.32,a.thrust)
  a.rim={...v,recall:!seen}
 }
 function plan(p,c,a){
  if(a.rest||a.evade||a.surfacing||a.victim||a.relay||c.body.distress>.35||
    a.integration?.sky.hazard||a.integration?.next.asleep)return
  const v=sense(p.ledges,c,a.range)
  a.face=v
  steer(c.rim,c.body,v,a,p.memory&&p.routes&&p.ledges.mode==='recall')
 }
 // The old yaw command and vertical fins remain independent. An extra
 // motor pair controls body trim and braking through zero into reverse.
 function motor(c,a){
  const m=c.rim,g=m.genes,h=a.integration?.state
  const x=Math.tanh(h?.[0]??0),y=a.deep?.features?.[0]??0
  if(a.rest||a.integration?.next.asleep){a.pitch=0;a.brake=0;return}
  a.pitch=Math.tanh(g[0]*a.dive+g[1]*c.body.change+g[2]*c.pitch+g[3]+g[4]*x+g[5]*y)
  if(c.bank){
   const w=c.bank.genes
   a.bank=Math.tanh(w[0]*a.turn+w[1]*a.dive+w[2]*c.yawRate+w[3]*c.roll+
    w[4]*c.pitch+w[5]*x+w[6]*y)
  }
  const close=a.face?.near&&a.face.offset==null
  const behind=a.targets?.[0]
  const rear=behind&&behind.dist<34&&!a.evade?Math.max(0,-behind.front):0
  const brake=Math.tanh(g[6]*+(m.back>0)+g[7]*+!!close+g[8]*rear+g[9]+g[10]*x+g[11]*y)
  a.brake=Math.max(0,brake)
  if(a.brake>0&&!a.victim&&!a.evade&&!a.surfacing){
   a.thrust+=(-.62-a.thrust)*a.brake
   if(a.thrust<0){delete a.policy;delete a.choice}
  }
 }
 function rotate(c,a,speed){
  // Damped angular response. Positive pitch points down. Reverse
  // reverses the axial component but leaves independent fin lift.
  const goal=(a.pitch??0)*.78
  c.pitch+=.23*(goal-c.pitch)
  c.yawRate+=.56*((.055+.38*c.g[2])*a.turn-c.yawRate)
  if(c.bank){
   const bank=c.bank
   bank.rate=.62*bank.rate+.12*(1.3*(a.bank??0)-c.roll)
   c.roll=Math.min(1.4,Math.max(-1.4,c.roll+bank.rate))
   c.e-=.004*bank.rate**2+.001*c.roll**2
  }
  a.axial=speed*Math.sin(c.pitch)
  c.e-=.004*(a.pitch??0)**2+.007*Math.min(0,a.thrust)**2
  return speed*Math.cos(c.pitch)
 }
 function commit(p,c,a,hit){
  const sys=p.ledges,m=c.rim,v=a.rim
  if(m.back)m.back--
  for(let i=0;i<2;i++)if(m.doubt[i])m.doubt[i]--
  // A collision while relying on recall is evidence against that cue.
  if(hit&&v?.recall)m.doubt[v.band]=64
  if(a.thrust<0){m.reverse++;sys.reverse++}
  if(hit){
   m.bumps++;sys.bumps++
   if(a.thrust>0&&!m.back)m.back=6
  }
  if(!p.memory||!p.routes){m.memory.fill(null);return}
  if(!v)return
  if(v.recall){m.recalls++;sys.recalls++;return}
  if(!v.near||Math.abs(v.offset)>4||p.frozen||!p.reinforce)return
  m.doubt[v.band]=0
  const old=m.memory[v.band],pressure=c.body.pressure
  m.memory[v.band]=old==null?pressure:old+.28*(pressure-old)
  m.looks++;sys.looks++
 }
 return {erode,relief,half,span,lip,top,opening,layout,enable,enableBank,hatch,blocked,resolve,sense,steer,plan,motor,rotate,commit}
})()
if(typeof module!=='undefined')module.exports=Ledges
