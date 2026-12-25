'use strict'
// Ground velocity persists across strokes. Forces and drag are evaluated
// in the swimmer's rotating frame, relative to the local water velocity.
const Hydro=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const touch=typeof module==='undefined'?Touch:require('./touch')
 const optic=typeof module==='undefined'?Optic:require('./optic')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const K=typeof module==='undefined'?Kelp:require('./kelp')
 const C=typeof module==='undefined'?Column:require('./column')
 const B=typeof module==='undefined'?Body:require('./body')
 const PainModel=typeof module==='undefined'?Pain:require('./pain')
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 function hatch(c,parent,p){
  let state=Math.imul(c.id,0xe95c2a43)>>>0
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const old=parent?.hydro
  const wires=Array.from({length:24},(_,j)=>clamp((old?.wires[j]??0)+(old ? .07 : .32)*(draw()-draw()),-1,1))
  c.hydro={trim:c.z,flow:[0,0,0],wires}
  if(p?.hydro?.optic)c.hydro.eye=optic.hatch(p.hydro.optic)
  if(p?.hydro?.senses){
   const gains=Array.from({length:24},(_,i)=>clamp((old?.skin?.gains[i]??0)+(old ? .08 : .43)*(draw()-draw()),-1,1))
   c.hydro.skin={gains,...receptors(null,C.temperature(c,p),C.light(p,c))}
  }
  if(p?.hydro?.touch)touch.hatch(c,parent,draw)
 }
 const quantize=x=>Math.round(64*x)/64
 function receptors(prior,temp,light){
  const thermal=clamp((temp-14)/12,-1,1)
  const warmth=prior?prior.warmth+.18*(thermal-prior.warmth):thermal
  const change=prior ? .7*prior.change+.3*Math.tanh(12*(thermal-prior.warmth)) : 0
  const brightness=quantize(clamp(light,0,1))
  const adapted=prior?prior.adapted+.04*(brightness-prior.adapted):brightness
  const contrast=quantize(brightness/(brightness+.12+.16*adapted))
  return {warmth,change,light:brightness,adapted,contrast}
 }
 function sense(p,c){
  const k=c.hydro.skin
  Object.assign(k,receptors(k,C.temperature(c,p),C.light(p,c)))
 }
 function enable(w,senses=false,tactile=false){
  for(const p of w.basins){
   if(!p.ledges||!p.physiology)throw Error('Water-relative motion needs a Combined body')
   if(p.hydro)continue
   p.hydro={ticks:0,speed:0,slip:0}
   if(senses)p.hydro.senses=true
   if(tactile)p.hydro.touch=true
   for(const c of p.cells)hatch(c,null,p)
  }
  return w
 }
 function project(c,nerves){
  const {wires,flow}=c.hydro
  for(let j=0;j<24;j++)nerves[j]+=wires[j]*flow[j%3]
  if(c.hydro.touch)touch.project(c.hydro.touch,nerves)
  const k=c.hydro.skin
  if(k){
   const x=[2*c.body.pressure-1,c.body.change,quantize(k.warmth),quantize(k.change),2*k.light-1,2*k.contrast-1]
   for(let j=0;j<24;j++)nerves[j]+=k.gains[j]*x[j%6]
  }
 }
 function ambient(p,c){
  const flow=H.water(p,c,c.z)
  if(p.currents){
   const tile=H.tiles[H.index(c.x,c.y)]
   flow.x+=tile.u;flow.y+=tile.v
   if(p.regions&&c.x>=lakeWidth/3&&c.x<2*lakeWidth/3&&c.y>=360)flow.x+=.64*Math.sin(p.t*Math.PI/160)
  }
  flow.z=C.current(p,c)
  return flow
 }
 function water(p,c){
  if(p.liquid)return H.fluid(p,c)
  const flow=ambient(p,c)
  if(p.currents&&p.ledges?.relief){
   for(const w of p.ledges.walls)if(!w.eroded)H.ledges.relief.arch(w,c,flow)
   H.ledges.relief.deflect(p.ledges.relief,c,flow)
  }
  return flow
 }
 // Solve m (v' - v) = force - k v' - q |v'| v' for each axis.
 function damp(v,force,k,q,mass){
  const u=v*mass+force,a=mass+k
  return 2*u/(a+Math.sqrt(a*a+4*q*Math.abs(u)))
 }
 function integrate(v,flow,yaw,pitch,roll,speed,fin,sink,kelp=0,mass=1){
  const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const cr=Math.cos(roll),sr=Math.sin(roll)
  const dx=v.x-flow.x,dy=v.y-flow.y,dz=v.z-flow.z
  const level=dx*co+dy*si,right=dy*co-dx*si,down=dz*cp-level*sp
  const axial=level*cp+dz*sp,lateral=right*cr+down*sr,normal=down*cr-right*sr
  const drag=.22*kelp
  const u=damp(axial,speed*(.065+.11*Math.abs(speed))+sink*sp,.065+drag,.11,mass)
  const r=damp(lateral,sink*cp*sr,.68+drag,.25,1.28*mass)
  const n=damp(normal,fin*(.40+.18*Math.abs(fin))+sink*cp*cr,.40+drag,.18,1.15*mass)
  const side=r*cr-n*sr,h=r*sr+n*cr,forward=u*cp-h*sp
  return {x:flow.x+forward*co-side*si,y:flow.y+forward*si+side*co,z:flow.z+u*sp+h*cp,
   axial:u,lateral:r,normal:n}
 }
 function buoyancy(trait,trim,depth){
  // Slowly regulated gas volume. Below trim the bladder compresses.
  return .36*(.5-trait)+.10*clamp(1-(10+trim)/(10+depth),-1,1)
 }
 function move(p,c,a,speed,flow=water(p,c)){
  const b=c.body,m=c.hydro,temp=C.temperature(c,p)
  const effort=a.dive*(.55+1.35*c.diving[3])
  const load=c.nest?.load
  const ballast=load==null ? 0 : p.nests.objects[load].stone ? .07 : .035
  const sink=buoyancy(c.diving[1],m.trim,c.z)+ballast
  const mass=.82+.18*Math.min(1,c.age/180)+ballast*2
  const v=integrate({x:b.vx,y:b.vy,z:c.vz},flow,c.a,c.pitch,c.roll||0,speed,effort,sink,p.forest?K.density(p,c):0,mass)
  b.vx=v.x;b.vy=v.y;c.vz=v.z
  m.trim+=.006*(c.z-m.trim)
  const z=c.z,x=c.x,y=c.y
  c.z=clamp(z+c.vz,3,C.D-3)
  if(c.z!==z+c.vz){
   if(c.pain&&c.vz>0)PainModel.strike(c,0,0,1,c.vz)
   c.vz=0
  }
  if(c.z>=120&&!H.clear(c,7)){
   if(c.pain)PainModel.strike(c,0,0,1,c.vz)
   c.z=119.99;c.vz=0
  }
  B.translate(p,c,false)
  const hit=H.ledges.resolve(p.ledges,c,7)
  if(m.touch){
   // Compare intended and resolved displacement, with seam wrapping.
   const dx=x+v.x-c.x,dy=y+v.y-c.y,dz=z+v.z-c.z
   const u=dx-lakeWidth*Math.round(dx/lakeWidth),w=dy-720*Math.round(dy/720)
   const push=Math.hypot(u,w,dz)
   if(push>.0001){
    // A radial correction on a sloping ellipsoid is not its normal.
    // The lost velocity points into the face that exerted the impulse.
    const x=v.x-b.vx,y=v.y-b.vy,z=v.z-c.vz,impact=Math.hypot(x,y,z)
    if(p.ledges.relief&&impact>.0001)touch.press(c,x,y,z,.32+.55*impact)
    else touch.press(c,u,w,dz,.32+.55*push)
   }
  }
  if(p.film)(typeof module==='undefined'?Grazing:require('./grazing')).commit(p,c,a,v,hit)
  H.ledges.commit(p,c,a,hit)
  C.metabolism(p,c,a,effort,temp)
  // Low-pass, saturating mechanoreceptors measured over this stroke.
  // No current map or ground coordinates are passed into the brain.
  const pressure=[Math.tanh(v.axial/3),Math.tanh(v.lateral),Math.tanh(v.normal/1.5)]
  for(let i=0;i<3;i++)m.flow[i]+=.28*(pressure[i]-m.flow[i])
  if(p.film){
   const grazer=typeof module==='undefined'?Grazing:require('./grazing')
   if(grazer.trained(p.film.mode))grazer.observe(p,c,a)
   if(p.film.mode==='recall')grazer.remember(p,c,a,hit)
  }
  if(p.hydro.optic){
   // The impulse has a direction even below the pain threshold, including
   // on old deep stones which do not trip the ledge resolver.
   const dx=v.x-b.vx,dy=v.y-b.vy,dz=v.z-c.vz,size=Math.hypot(dx,dy,dz)
   let contact=null
   if(size>.0001){
    const u=Math.cos(c.a),s=Math.sin(c.a)
    // Rapid slip receptors sample local water again as the body yields.
    // No world position, ground velocity or wall identity goes to the eye.
    const fx=b.vx-flow.x,fy=b.vy-flow.y
    contact={axis:[quantize((dx*u+dy*s)/size),quantize((dy*u-dx*s)/size),quantize(dz/size)],
     slip:[fx*u+fy*s,fy*u-fx*s,c.vz-flow.z].map(q=>quantize(Math.tanh(q/3)))}
   }
   optic.stroke(p,c,a,hit,contact)
   if(p.navigation?.trail){
    // Sample the same pressure channels before temporal smoothing so
    // turns don't rotate old water slip into a new direction.
    const eye=m.eye,turn=a.motionCue.yaw
    if(contact)a.strideCue={turn,front:eye.forward,side:eye.side}
    else{
     const [f,s,n]=pressure.map(x=>Math.atanh(clamp(quantize(x),-.97,.97)))
     const roll=quantize(c.roll||0),pitch=quantize(c.pitch)
     const down=1.5*n*Math.cos(roll)+s*Math.sin(roll)
     a.strideCue={turn,front:3*f*Math.cos(pitch)-down*Math.sin(pitch)+eye.driftF,
      side:s*Math.cos(roll)-1.5*n*Math.sin(roll)+eye.driftS}
    }
   }
  }
  p.hydro.ticks++;p.hydro.speed+=Math.hypot(b.vx,b.vy,c.vz);p.hydro.slip+=Math.abs(v.lateral)
 }
 return {touch,optic,hatch,enable,receptors,sense,project,ambient,water,damp,integrate,buoyancy,move}
})()
if(typeof module!=='undefined')module.exports=Hydro
