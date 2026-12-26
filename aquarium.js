'use strict'

// Geometry buffers use three units per metre. Apply the chosen depth once at projection.
// The CPU uses the same basis for hit tests and back-projection as the GPU.
function cameraPose(w,h,yaw,pitch,zoom,focus,depth=3){
 const u=Math.cos(yaw),v=Math.sin(yaw),s=Math.sin(pitch),c=Math.cos(pitch)
 // One isotropic scale per viewport. Refitting the bounding box every
 // time the camera turns made rigid reefs stretch with the yaw angle.
 const fit=Math.sqrt(w*h/(W*860))
 const sx=(depth===1?Math.min(h/410,fit*(w<h?1.92:1.19)):Math.min(h*.745/540,.92*fit))*zoom,sy=sx
 const origin=focus?[focus.x,focus.y,focus.z*depth]:[W/2,360,90*depth]
 const right=[u,v,0],down=[-v*s,u*s,c],near=[-v*c,u*c,-s]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 function project(o){
  const d=[o.x-origin[0],o.y-origin[1],o.z*depth-origin[2]]
  return {x:w/2+sx*dot(d,right),y:h*.493+sy*dot(d,down),d:dot(d,near)}
 }
 function unproject(x,y){
  const a=(x-w/2)/sx,b=(y-h*.493)/sy
  const pt=origin.map((o,i)=>o+a*right[i]+b*down[i])
  return {x:Math.min(W-1,Math.max(0,pt[0])),y:Math.min(719,Math.max(0,pt[1])),z:Math.min(177,Math.max(3,pt[2]/depth))}
 }
 return {depth,origin,right,down,near,sx,sy,project,unproject}
}

// A moving perspective camera on the same torus as the swimmers.
// Project only the nearest image. The fog limit is inside a half-period.
function driftPose(w,h,yaw,pitch,zoom,eye){
 const pose=cameraPose(w,h,yaw,pitch,1,eye,1)
 const f=.66*Math.max(w,h)*zoom,{right,down,near}=pose
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 pose.sx=pose.sy=f/154
 pose.drift=true
 pose.project=o=>{
  const d=[wrap(o.x-eye.x,W),wrap(o.y-eye.y,H),o.z-eye.z]
  const distance=-dot(d,near)
  if(distance<2||Math.hypot(...d)>306)return {x:-1e5,y:-1e5,d:-distance}
  return {x:w*.5+f*dot(d,right)/distance,y:h*.493+f*dot(d,down)/distance,d:-distance}
 }
 // Open-water taps land on the plane through the middle of the view.
 pose.unproject=(x,y)=>{
  const a=(x-w*.5)/f,b=(y-h*.493)/f
  const ray=i=>154*(right[i]*a+down[i]*b-near[i])
  return {x:(eye.x+ray(0)+W)%W,y:(eye.y+ray(1)+H)%H,z:Math.max(3,Math.min(177,eye.z+ray(2)))}
 }
 return pose
}

// Rooted 3D fronds. The same centre lines drive both renderers.
function visibleBed(b,pose,w,h){
 if(pose.drift)return Math.hypot(wrap(b.x-pose.origin[0],W),wrap(b.y-pose.origin[1],H))<394+b.radius
 const {x,y}=pose.project({x:b.x,y:b.y,z:(Kelp.bottom(b)+Kelp.crown(b))*.5})
 const margin=(b.radius+88+pose.depth*100)*pose.sx
 return x>=-margin&&y>=-margin&&x<w+margin&&y<h+margin
}
function fronds(pool,visit,visible,rest=false){
 if(!pool.forest)return
 const phase=pool.t*.029
 for(const bed of pool.forest.beds){
  if(visible&&!visible(bed))continue
  const base=Kelp.bottom(bed),h=base-Kelp.crown(bed)
  // Sample at two heights per stand. Lower fronds can be sheltered
  // even when the canopy reaches into fast water above the rock.
  const sample=t=>Hydro.water(pool,{x:bed.x,y:bed.y,z:base-t*h})
  const lower=pool.hydro?sample(.5):null,upper=pool.hydro?sample(1):null
  for(let j=0;j<11;j++){
   const a=j*2.4+bed.x,r=bed.radius*.79*Math.sqrt(j/11)
   const x=bed.x+r*Math.cos(a),y=bed.y+r*Math.sin(a)
   const root=Kelp.bottom(bed,x-bed.x,y-bed.y)
   const height=(root-base+h)*(1-.43*j/11)
   const current=!lower&&pool.anticipation?Habitat.water(pool,{x,y},root-height):{x:0,y:0}
   const curve=t=>{
    const sway=rest?0:7*Math.sin(phase+x*.012+t*3)+4*Math.sin(phase*.61+y*.02+t*6)
    const fan=bed.bank?5:bed.kind===1?24:9
    const q=Math.max(0,2*t*height/(root-base+h)-1)
    const bend=axis=>lower?25*Math.tanh(1.4*(lower[axis]+q*(upper[axis]-lower[axis]))):42*current[axis]
    return [x+t*(sway+fan*Math.cos(a)+t*bend('x')),y+t*(fan*Math.sin(a)+(rest?0:5*Math.cos(phase+t*5))+t*bend('y')),(root-t*height)*3]
   }
   visit(bed,curve,a,j)
  }
 }
}

// A tuft bends along the local tangent. The root, food contact point and
// collision surface stay fixed. Return scene coordinates for both renderers.
function reefBlades(pool,o,near,visit){
 const [x,y,z,a,b,h]=pool.ledges.relief.forms[o.face]
 const nx=(o.x-x)/a,ny=(o.y-y)/b,nz=(o.z-z)/h
 if(near&&nx*near[0]+ny*near[1]+nz*near[2]<0)return
 const current=Hydro.water(pool,o)
 const u=nx/a,v=ny/b,w=nz/h
 const d=(u*current.x+v*current.y+w*current.z)/(u*u+v*v+w*w)
 const dx=7*Math.tanh(current.x-d*u),dy=7*Math.tanh(current.y-d*v),dz=9*Math.tanh(current.z-d*w)
 for(let j=-2;j<=2;j++){
  const bx=o.x+ny*j*2.3,by=o.y-nx*j*2.3,k=6+1.5*Math.sin(pool.t*.018+j+o.x)
  visit([bx-ny*2,by+nx*2,3*o.z-3],[bx+ny*2,by-nx*2,3*o.z+3],
   [bx+nx*k+dx,by+ny*k+dy,3*o.z+nz*k*2+dz])
 }
}

// Chemical fields are visible only in the experiment view.
// Neutral specks trace the local 3D field. Keep this decorative state out
// of saves and random streams. Re-seed after gaps in viewing a basin.
const driftClouds=new WeakMap()
function waterSpecks(pool,light,draw){
 if(!pool.liquid||!pool.currents)return
 let cloud=driftClouds.get(pool.ledges||pool)
 const seed=i=>({x:W*((i*.61803399)%1),y:720*((i*.41421356)%1),z:180*((i*.73205081)%1)})
 if(!cloud||pool.t-cloud.t>16||pool.t<cloud.t){
  cloud={t:pool.t,points:Array.from({length:192},(_,i)=>seed(i+1))}
  driftClouds.set(pool.ledges||pool,cloud)
 }
 const dt=pool.t-cloud.t
 for(let i=0;i<cloud.points.length;i++){
  let o=cloud.points[i]
  if(dt){
   const u=Liquid.sample(pool,o)
   o.x=(o.x+dt*u.x+W)%W;o.y=(o.y+dt*u.y+720)%720
   o.z=Math.min(180,Math.max(0,o.z+dt*u.z))
  }
  if(!world.clear(o,0)||pool.ledges&&world.ledges.blocked(pool.ledges,o,0,0,0)){
   if(dt)cloud.points[i]=seed(193+pool.t*7+i)
   continue
  }
  if(!light||i%2)draw(o)
 }
 cloud.t=pool.t
}

function springMist(pool,light,emit){
 if(!pool.basin?.springs)return
 for(const s of pool.basin.springs){
  const n=light?42:88
  for(let k=0;k<n;k++){
   const phase=(k*.618034+(pool.currents?pool.t/245:0))%1
   const angle=k*2.4+phase*3,r=12+(k*13%44)+22*phase
   emit({x:s.x+Math.cos(angle)*r,y:s.y+Math.sin(angle)*r,z:175-152*phase},
    .18+.7*Math.sin(phase*Math.PI),k%7===0?5:2.4)
  }
 }
}

// Garden fans attach at the lower lip. Depth is tripled in scene space.
function gardenFans(pool,branch){
 if(!pool.orchard)return
 for(const b of pool.orchard.beds){
  const root=[b.x-29*b.side,b.y,3*(b.z+18)]
  const fork=[b.x-16*b.side,b.y,3*(b.z+10)]
  branch(root,fork,3)
  for(let k=-2;k<=2;k++){
   const elbow=[b.x-7*b.side,b.y+7*k,b.z*3+18]
   const tip=[b.x,b.y+11*k,b.z*3+3*Math.cos(k*2)]
   branch(fork,elbow,2)
   branch(elbow,tip,1.4)
  }
 }
}

// A translucent rosette surrounds each suspended plankton colony.
// The rim opens with the local ripening pulse. Both renderers use the
// same placement and clock, with no effect on fish or spawning.
function rosettes(pool,line,bud){
 if(pool.reef86)for(const b of pool.reef86.beds){
  // Feeding fronds spread into a broad crown. The closed canopy curls
  // around a hollow where a hunting fish can wait.
  const open=LivingReef.open(pool.reef86,b,pool.t)
  const color=b.scent?[1,.71,.29]:[.31,.99,.74]
  const root=[b.x,b.y,3*b.z+22],sway=Math.sin(pool.t*.045+b.y)*3
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4+b.x,dx=Math.cos(a),dy=Math.sin(a)
   const stem=[b.x+dx*14,b.y+dy*14,3*b.z+9]
   const reach=open?24+sway:9+sway*.4
   const tip=[b.x+sway+dx*reach,b.y+dy*reach,3*b.z+(open?-5:-18)+3*Math.cos(a*3)]
   line(root,stem,color);line(stem,tip,color)
   if(open||j%2===0)bud(tip,color,open?1:.04)
  }
 }
 if(!pool.grounds)return
 const colors=[[.55,.94,.62],[1,.75,.39],[1,.52,.8]]
 for(const b of pool.grounds.beds){
  const root=[b.x,b.y,b.z*3+15],shade=colors[b.kind]
  for(let j=0;j<6;j++){
   const a=j*Math.PI/3+.12*Math.sin(pool.t*.038+b.x)
   const r=5+6*b.scent
   const tip=[b.x+Math.cos(a)*r,b.y+Math.sin(a)*r,b.z*3+2+3*Math.sin(a*2)]
   line(root,tip,shade)
   bud(tip,shade,b.scent)
  }
 }
}

// Flexible gorgonian branches. Both views use the same endpoints.
function thicketArms(pool,light,line){
 const reef=pool.anemones
 if(!reef?.hubs)return
 for(const o of reef.beds){
  const h=reef.hubs[o.hub]
  const a=[h.x,h.y,h.z*3],b=[o.x,o.y,o.z*3]
  if(light){line(a,b,.68);continue}
  const lift=5+Math.sin(pool.t*.04+h.phase)*2
  const elbow=[.6*a[0]+.4*b[0],.6*a[1]+.4*b[1],.6*a[2]+.4*b[2]+lift]
  line(a,elbow,1.25);line(elbow,b,.62)
 }
}

// Pulses spread out from a swimmer after an abrupt increase in thrust.
// This short wake is a visual trace. Sensing uses the emission position.
function tailWaves(pool,light,emit){
 if(!pool.lateral)return
 for(const c of pool.cells){
  const elapsed=c.age+10-c.lateral.kick
  if(elapsed>=8)continue
  const n=light?12:22,r=5+3.8*elapsed
  const u=Math.cos(c.a),v=Math.sin(c.a),x=c.x-14*u,y=c.y-14*v
  for(let i=0;i<n;i++){
   const theta=(i/(n-1)-.5)*3.8
   const side=r*Math.sin(theta),behind=r*Math.cos(theta)
   emit([x-u*behind-v*side,y-v*behind+u*side,c.z*3+.52*side],[.42,.86,.93],2.1,(8-elapsed)*.085)
  }
 }
}
// On contact one pectoral fin sweeps forward and slowly folds back.
function finReach(c,side){
 const probe=c.anemone?.probe
 if(probe?.side!==side||c.age<probe.age)return 0
 return Math.max(0,1-(c.age-probe.age)/7)**2
}
function bodyBend(c,pool){
 const old=pool.anemones&&Turnover.modes[pool.anemones.mode]?c.anemone?.bend||0:0
 const startle=c.lateral?Math.min(1,Math.max(0,(c.lateral.next-c.age-5)/4)):0
 return Math.max(old,startle)
}

// The crown retracts quickly after touch. A short check and a full
// feeding both send a ripple. Tips spread again just before reopening.
function crownSpread(o,t){
 if(o.shut<=t)return 1
 const elapsed=t-(o.fold??o.shut-120)
 const x=Math.max(0,1-elapsed/2,1-(o.shut-t)/5)
 return .13+.87*x*x*(3-2*x)
}
function reefBlooms(pool,light,emit,petal){
 if(pool.anemones)for(const o of pool.anemones.beds){
  const shade=Anemones.colors[o.kind],spread=crownSpread(o,pool.t)
  if(o.shut>pool.t){
   const age=pool.t-(o.fold??o.shut-120)
   if(age<9)for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=6+age*1.7
    emit([o.x+r*Math.cos(a),o.y+r*.72*Math.sin(a),o.z*3+r*.7*Math.sin(a)],[.67,.95,1],2.7,.8-age*.08)
   }
   if(spread<.14){emit([o.x,o.y,o.z*3],shade,3,.35);continue}
  }
  const wind=1.8*Math.sin(pool.t*.13+o.x)*spread,base=[o.x,o.y,o.z*3]
  const n=light?4:7
  for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n+o.y,dx=Math.cos(a),dy=Math.sin(a)
   const lift=5+1.4*Math.sin(.12*pool.t+3*a)
   const tip=[o.x+wind+6*spread*dx,o.y+6*spread*dy,o.z*3+spread*(-lift+2*dy)]
   if(!light&&petal){
    const foot=[o.x+spread*(dx+2*dy),o.y+spread*(dy-2*dx),o.z*3-2*spread]
    petal(base,foot,tip,shade)
   }
   emit(tip,shade,(light?3.4:3)*(.6+.4*spread),.45+.4*spread)
  }
  emit(base,shade,3+3*spread,.63)
 }
 if(!pool.curiosity)return
 for(const b of pool.forest.beds){
  const beat=pool.curiosity.beats[b.kind]
  if(!beat)continue
  const z=Kelp.crown(b)*3,t=(pool.t-pool.curiosity.since-1)%4
  const flash=beat.flash!=null
  const shade=flash?(beat.flash?[1,.73,.24]:[.27,.68,1]):[.69,.98,.88]
  for(let i=0;i<9;i++){
   const a=i*Math.PI*2/9,r=18+5*Math.sin(i*3)
   const d=flash?0:(beat.down?1:-1)*(2+t*8)
   emit([b.x+r*Math.cos(a),b.y+r*Math.sin(a),z+d],shade,flash?6:3.5,1)
  }
 }
}

// Animate loose grains around the same drifting center used by vision.
// A fan beats harder through the eight ticks after a sweep begins.
function grains(pool,light,emit){
 // Sand suspended in the same moving bands that dim the eye. Sample
 // each bank in a fixed order to avoid flicker and simulation draws.
 if(pool.shallows)for(const b of pool.shallows){
  for(let i=0;i<(light?48:108);i++){
   const x=b.x+((i*73+pool.t*b.speed)%260+260)%260-130
   const y=b.y+(i*91)%212-106,z=28+(i*47)%147
   const o={x,y,z},strength=ShoalWater.opacity(pool.shallows,pool.t,o)
   if(strength>.08)emit(o,[.82,.71,.48],39+25*strength,Math.min(.24,.14*strength))
  }
 }
 if(!pool.silt)return
 for(const o of pool.silt.clouds){
  const t=o.age/Silt.lifetime,r=6+30*Math.sqrt(t)
  emit(o,[.98,.58,.22],r*3.4,(1-t)*o.mass*.78)
  for(let j=0;j<(light?10:26);j++){
   const q=2.4*j+t*3,s=r*(.14+.86*(j*37%29)/29)
   const x=o.x+s*Math.cos(q),y=o.y+s*Math.sin(q)
   const z=Math.min(178,o.z+s*Math.sin(j*4.2+t*5)*.42)
   emit({x,y,z},[1,.76,.43],1.3+2*(1-t),(1-t)*Math.min(1,o.mass*2))
  }
 }
}
// The jaw leads the gill cover in the existing respiratory cycle.
// Feeding can open it further. Rendering never advances the cycle.
function mouthOpening(c,feeding){
 const b=c.body
 return b?Math.max(feeding,(.08+.52*b.breath)*(.5+.5*Math.sin(b.phase+1.65))):feeding
}

// The solid faces used by the simulation, faceted with irregular seams.
// A warmer or cooler mineral band marks each wall at every depth.
// Store mesh data off the pool so drawing and saving never interact.
const reefMeshes=new WeakMap()
// Static, faceted strata. The same axes determine occlusion and contact.
// Downward roots have hanging tips. Banks carry short blades on the crest.
function reliefMesh(terrain){
 if(reefMeshes.has(terrain))return reefMeshes.get(terrain)
 const faces=[],color=terrain.color
 let state=16443
 const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
 for(const [x,y,z,a,b,h] of terrain.forms){
  const bridge=z!==0&&z!==180,count=bridge?22:16,sign=z?-1:1
  const point=(u,t)=>[x+a*Math.cos(u)*Math.cos(t),y+b*Math.sin(u)*Math.cos(t),3*(z+sign*h*Math.sin(t))]
  let prev
  for(let j=bridge?-7:0;j<=7;j++){
   const row=[]
   for(let i=0;i<count;i++)row.push(point((i+.17*(j%2))*TAU/count,Math.PI*j/14))
   if(prev)for(let i=0;i<count;i++){
    const next=(i+1)%count
    const l=(.47+.3*draw()+.15*Math.cos(i*TAU/count))*(.5+j*.07)
    const tint=color.map((c,k)=>[.063,.155,.158][k]+c*(.19+.15*Math.sin(.64*j+i*.37)+.06*draw()))
    faces.push([prev[i],row[i],prev[next],tint,l],[row[i],row[next],prev[next],tint,l*.8])
   }
   prev=row
  }
  const root=!z,grass=terrain.name==='Seagrass banks'
  for(let i=0;i<(grass?65:26);i++){
   const u=draw()*TAU,t=.5+draw(),base=point(u,t)
   const l=9+draw()*(root?60:grass?29:19)
   const tip=[base[0]+8*Math.cos(u),base[1]+7*Math.sin(u),base[2]+sign*l]
   const tint=grass?[.32,.84,.42]:root?[.53,.54,.26]:color
   const width=grass?1.5:2.5
   faces.push([base,[base[0]+width,base[1]+width,base[2]],tip,tint,.9])
   if(!grass)for(const d of [-1,1]){
    const fork=base.map((v,k)=>(v+tip[k])/2)
    faces.push([fork,[fork[0]-2,fork[1]+1,fork[2]],[tip[0]+6*d,tip[1]-7*d,tip[2]],tint,1.12])
   }
  }
 }
 reefMeshes.set(terrain,faces)
 return faces
}
function reefMesh(wall){
 if(wall.eroded)return []
 if(reefMeshes.has(wall))return reefMeshes.get(wall)
 const faces=[]
 const teal=wall.band===0
 let n=75941+wall.x
 const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
 const band=teal?[.24,.68,.58]:[.85,.47,.25]
 for(const box of wall.boxes){
  const [x0,x1,y0,y1,z0,z1]=box
  function panel(point,cols,rows,shade,cap){
   let last
   for(let j=0;j<=rows;j++){
    const row=[]
    for(let i=0;i<=cols;i++){
     const x=(i+(i&&i<cols ? .4*(random()-.5):0))/cols
     const y=(j+(j&&j<rows ? .4*(random()-.5):0))/rows
     const v=point(x,y)
     // Fluted rock faces and shallow, weathered bands break up the
     // outline. Keep the irregularities well inside the body clearance.
     const a0=v[2]*.046+v[1]*.051
     v[0]+=Math.sin(a0)*2.1+Math.sin(a0*3.77)*.95
     v[1]+=Math.cos(v[2]*.084)*1.8
     v[2]+=Math.sin(v[0]*.13+v[1]*.16)*2.7
     row.push(v)
     if(!j||!i)continue
     const level=(v[2]+last[i-1][2])/6
     const layer=.58+.18*Math.sin(level*.26)+.3*random()
     const a=layer*shade*(1.16-level/290)
     const stone=teal?[.12,.34,.39]:[.29,.29,.34]
     const color=cap||j%4===1?band:stone
     faces.push([last[i-1],last[i],row[i-1],color,a],[row[i-1],last[i],v,color,a*(.72+.4*random())])
    }
    last=row
   }
  }
  const cols=Math.ceil((y1-y0)/42),rows=Math.ceil((z1-z0)/10)
  for(const s of [0,1]){
   panel((u,v)=>[s?x1:x0,y0+(y1-y0)*u,3*(z0+(z1-z0)*v)],cols,rows,s ? .92:1.18,false)
   panel((u,v)=>[x0+(x1-x0)*u,s?y1:y0,3*(z0+(z1-z0)*v)],2,rows,s?1.08:.88,false)
   if(!s||z1<180)panel((u,v)=>[x0+(x1-x0)*u,y0+(y1-y0)*v,3*(s?z1:z0)],1,cols,s ? .58:1.54,true)
  }
 }
 // Small branching sea fans grow on the exposed upper ledges.
 for(const z of [Ledges.top,wall.z+Ledges.lip]){
  for(let i=0;i<11;i++){
   const root=[wall.x+random()*19-9.5,wall.y+(random()-.5)*146,z*3+3]
   const color=teal?[.56,.95,.62]:[1,.54,.35]
   for(let j=-2;j<=2;j++){
    const tip=[root[0]+j*3,root[1]+j*4,root[2]-7-13*random()]
    faces.push([root,[root[0]-2,root[1]+1,root[2]-4],tip,color,.6+random()*.5])
   }
  }
 }
 reefMeshes.set(wall,faces)
 return faces
}

function makeAquarium(canvas,mobile=false){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:!mobile,powerPreference:'low-power'})
 if(!gl)return simpleAquarium(canvas)
 function program(v,f){
  const obj=gl.createProgram()
  for(const [kind,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const shader=gl.createShader(kind)
   gl.shaderSource(shader,source);gl.compileShader(shader)
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
   gl.attachShader(obj,shader)
  }
  gl.linkProgram(obj)
  if(!gl.getProgramParameter(obj,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(obj))
  return obj
 }
 const sky=program(`
 attribute vec2 position;
 varying vec2 uv;
 void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`,`
 precision highp float;
 varying vec2 uv;
 uniform float time,sun,tilt,shade,cruise;
 uniform vec3 centre,across,below;
 ${Sunlight.shafts}
 float wave(vec2 p){
   return sin(p.x*13.+sin(p.y*17.+time)*2.+time)+sin(p.x*32.-p.y*19.+time*.6)+.7*sin(p.x*55.+p.y*41.-time);
 }
 void main(){
  vec3 at=centre+across*(uv.x-.5)+below*(.507-uv.y);
  float x=(at.x+.53*at.y)*.0011,y=mix(at.z/180.,.51,tilt);
  if(cruise>.5){
   x=uv.x*.82+.12*across.y;
   y=.04+(.63-uv.y)*.92+tilt*.52;
   at=vec3((x+y*.52)*860.,410.+x*91.,y*180.);
  }
  float surfaceLight=smoothstep(-1.25,0.,y);
  y=clamp(y,.01,1.);
  float d=y;
  float r=x+.0013*at.z+cruise*y*.16+time*.008;
  float glint=wave(vec2(x*1.8,1./(.045+abs(y-.053))*.064));
  float top=exp(-abs(y-.058)*18.)*(1.-tilt);
  float ray=effects.y*scatter(at,time)*(1.-tilt*.76)*(1.-cruise*.51);
  float window=exp(-pow(abs(r-.63)*2.6,2.));
  vec3 col=mix(vec3(.012,.04,.091),vec3(.018,.36,.396),pow(max(0.,1.-d),1.85));
  col+=vec3(.10,.33,.29)*window*exp(-d*2.)*(.82+.14*sin(r*11.+time*.2));
  float streak=(.5+.5*sin(39.*r+2.4*sin(15.*r+time*.3)+time*.23));
  streak=streak*streak*streak+.22*pow(.5+.5*sin(141.*r-time*.3),5.);
  col+=vec3(.38,.69,.54)*(ray+effects.y*.46*streak*window*exp(-d*2.)*(1.-tilt))*(.32+.68*sun);
  col+=vec3(.25,.41,.32)*top*(.65+.23*glint+.4*window);
  col+=vec3(.33,.42,.29)*top*pow(max(0.,glint*.36),4.);
  if(shade>3.5){
   col=vec3(col.r*.94+col.g*.16,col.g*1.18,col.b*.84);
  }else if(shade>2.5){
   col=vec3(col.r*.44+col.b*.35,col.g*.52,col.b*.95);
  }else if(shade>1.5){
   col=mix(col,vec3(col.g*1.52,col.g*1.10,col.b*.54),.78*(1.-d));
   col+=vec3(.042,.052,.009)*window;
  }else col=mix(col,vec3(col.r*.84+col.g*.08,col.g*.68,col.b*1.14),shade);
  col*=.5+.5*sun;
  col=mix(vec3(.006,.067,.106),col,.32+.68*surfaceLight);
  for(int i=0;i<2;i++){
   float j=float(i);
   float floorY=.72+j*.081+.048*wave(vec2(x*.95+j*.44,1.7*j));
   col=mix(col,vec3(.012,.12-j*.04,.16-j*.044),smoothstep(floorY-.08,floorY+.08,y)*.56*(1.-tilt));
  }
  if(cruise>.5){
   float ridge=.62+.09*wave(vec2(x*.94,1.4))+.026*wave(vec2(x*2.4,.35));
   col=mix(col,vec3(.014,.175,.205),.42*smoothstep(ridge-.016,ridge+.04,y));
  }
  col*=1.-.85*dot(uv-.5,uv-.5);
  gl_FragColor=vec4(col,1.);
 }`)
 // Shade the diffuse water at half resolution or one third in Light.
 // Reef detail and the fish stay at the main canvas resolution.
 const backdrop=gl.createTexture(),target=gl.createFramebuffer()
 gl.bindTexture(gl.TEXTURE_2D,backdrop)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 let skyW,skyH
 const composite=program(`
 attribute vec2 position;
 varying vec2 uv;
 void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`,`
 precision mediump float;
 varying vec2 uv;
 uniform sampler2D water;
 void main(){gl_FragColor=texture2D(water,uv);}`)
 function beginBackdrop(divisor){
  const w=Math.ceil(canvas.width/divisor),h=Math.ceil(canvas.height/divisor)
  gl.bindFramebuffer(gl.FRAMEBUFFER,target)
  if(skyW!==w||skyH!==h){
   skyW=w;skyH=h
   gl.bindTexture(gl.TEXTURE_2D,backdrop)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,backdrop,0)
  }
  gl.viewport(0,0,w,h)
 }
 const geo=program(`
 precision highp float;
 attribute vec3 pos,rgb;
 attribute float radius;
 attribute vec2 uv;
 uniform vec3 origin,right,down,nearby;
 uniform vec2 lowerFlow,upperFlow;
 uniform float shrink;
 uniform float time,scale,light,kind,depth;
 uniform float cruise;
 varying vec3 tint,place;
 varying float mist;
 varying vec2 surface;
 varying float fog,variant;
 void main(){
   vec3 world=vec3(pos.xy,pos.z/3.);
   vec3 p=vec3(pos.xy,world.z*depth)-origin;
   if(kind<-.1&&kind>-.4){
    float t=radius;
    vec2 flow=mix(lowerFlow,upperFlow,max(0.,2.*t-1.));
    float phase=time*1.611;
    p.x+=t*(7.*sin(phase+pos.x*.012+t*3.)+4.*sin(phase*.61+pos.y*.02+t*6.)+t*flow.x);
    p.y+=t*(5.*cos(phase+t*5.)+t*flow.y);
    p.z+=t*shrink*depth;
   }
   if(kind>2.5){p.x+=4.*sin(pos.y+time);p.z+=6.*sin(pos.x+time*.4);}
   place=vec3(p.xy+origin.xy,(p.z+origin.z)/depth);
   if(cruise>.5){
    vec2 span=vec2(${W}.,720.);
    p.xy-=span*floor(p.xy/span+.5);
   }
   float z=dot(p,nearby);
   gl_Position=vec4(dot(p,right),.014-dot(p,down),-z/1550.,1.);
   gl_PointSize=max(1.,abs(radius)*scale);
   mist=0.;
   if(cruise>.5){
    float d=-z;
    gl_Position=vec4(dot(p,right),.014*d/154.-dot(p,down),(1.0128*d-4.0256)/154.,d/154.);
    // Both sides of the wrap seam lie outside the visible neighbourhood.
    if(max(abs(p.x),abs(p.y))>286.)gl_Position.z=gl_Position.w+1.;
    gl_PointSize*=clamp(154./max(1.,d),.4,3.);
    mist=smoothstep(133.,305.,length(p));
   }
   fog=clamp(.20-z*.00053+world.z*.00042,.03,.7);
   variant=radius;
   surface=kind< -2.5?rgb.xy:(kind< -1.5?pos.xy:uv);
   float water=clamp(world.z/180.,0.,1.);
   vec3 pigment=rgb*mix(vec3(1.14,1.09,1.),vec3(.48,.72,.84),water);
   tint=(kind<1.5?mix(pigment,vec3(.018,.205,.225),fog):rgb*(1.-fog))*(.78+.22*light);
 }`,`
 precision highp float;
 uniform float kind,time,scale,light;
 uniform vec3 nearby;
 uniform sampler2D distanceWater;
 uniform vec2 screenSize;
 ${Sunlight.lighting}
 uniform float cruise;
 varying vec3 tint,place;
 varying float mist;
 varying vec2 surface;
 varying float fog,variant;
 void main(){
   if(mist>=1.)discard;
   if(kind< -2.5){
    float falloff=1.-smoothstep(.07,1.,dot(surface,surface));
    gl_FragColor=vec4(.006,.041,.061,falloff*variant*(1.-mist));return;
   }
   if(kind< -1.5){
    // World-space sand ripples, a winding channel and moving refracted light.
    vec2 v=surface*.022;
    float channel=abs(v.y-8.+sin(v.x*.59)*1.8+sin(v.x*.92));
    float shoal=smoothstep(.2,3.,channel);
    float ripples=texture2D(swells,surface/247.).a;
    float sand=.88+.24*ripples+.07*sin(v.x+v.y*.5);
    vec3 bed=illuminate(tint*sand*mix(.51,1.,shoal),place,time,light,fog,0.);
    vec2 outer=abs(surface-vec2(${W/2}.,360.))-vec2(${W/2}.,360.);
    float ext=1.-smoothstep(20.,259.,max(outer.x,outer.y));
    float fade=cruise>.5?1.:smoothstep(0.,.27,-nearby.z)*ext;
    vec3 colour=mix(bed,vec3(.02,.155,.185),fog*.8);
    if(cruise>.5)colour=mix(colour,texture2D(distanceWater,gl_FragCoord.xy/screenSize).rgb,mist);
    gl_FragColor=vec4(colour,fade);return;
   }
   if(kind<.5){
    vec3 col=tint;
    if(kind< -.5){
     // Body coordinates follow the spine so marks stay attached during turns.
     float x=surface.x,y=surface.y;
     float detail=smoothstep(.92,3.,scale);
     float flank=1.-smoothstep(3.,6.,x);
     float band=sin(x*(1.18+.18*variant)+y*1.7);
     float stripe=smoothstep(.35,.92,band)*(1.-smoothstep(-.52,.45,y));
     vec2 cell=vec2(x*1.26+y*.6,y*7.8);
     cell.x+=.5*mod(floor(cell.y),2.);
     vec2 d=fract(cell)-.5;
     float fleck=(1.-smoothstep(.08,.205,dot(d,d)))*d.x;
     float line=1.-smoothstep(.015,.1,abs(y+.13-.045*sin(x*.55)));
     col=tint*(1.-flank*(.25*stripe+.35*detail*fleck));
     col+=flank*(.10+.10*detail)*line*vec3(.72,.96,1.);
    }
    col=illuminate(col,place,time,light,fog,kind<-.5?1.:0.);
    if(cruise>.5)col=mix(col,texture2D(distanceWater,gl_FragCoord.xy/screenSize).rgb,mist);
    gl_FragColor=vec4(col,1.);return;
   }
   vec2 delta=(gl_PointCoord-.5)*2.;
   float r=dot(delta,delta);
   if(r>1.)discard;
   if(kind<1.5){
    if(variant<0.){
     // Limbal rim, iris, pupil and two glints. Always face the viewer.
     vec3 eye=mix(vec3(.008,.025,.045),tint*(.82+.4*delta.y),smoothstep(.26,.39,r)*(1.-smoothstep(.72,.96,r)));
     float glint=1.-smoothstep(.01,.078,dot(delta+vec2(.28,.33),delta+vec2(.28,.33)));
     glint+=.58*(1.-smoothstep(.002,.021,dot(delta-vec2(.34,.08),delta-vec2(.34,.08))));
     gl_FragColor=vec4(mix(eye,vec3(.97,1.,1.),glint),(1.-smoothstep(.78,1.,r))*(1.-mist));return;
    }
    gl_FragColor=vec4(tint,(1.-smoothstep(.66,1.,r))*(1.-mist));return;
   }
   float a=exp(-5.*r);
   if(kind>2.5)a*=.53;
   gl_FragColor=vec4(tint,a*(1.-mist));
 }`)
 function upload(data){
  const buffer=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  return buffer
 }
 const quad=upload([-1,-1,3,-1,-1,3])
 const locations=new Map()
 function lookUp(obj,key,find){
  if(!locations.has(obj))locations.set(obj,new Map())
  const cache=locations.get(obj)
  if(!cache.has(key))cache.set(key,find.call(gl,obj,key))
  return cache.get(key)
 }
 const uni=(obj,key)=>lookUp(obj,key,gl.getUniformLocation)
 const loc=(obj,key)=>lookUp(obj,key,gl.getAttribLocation)
 function attribute(obj,key,n,stride,offset){
  const i=loc(obj,key)
  gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset)
 }
 const rng={state:74615},rnd=()=>random(rng)
 // Keep the backing arrays between frames. WebGL copies only the filled prefix.
 class Stream {
  constructor(Type=Float32Array){
   this.data=new Type(4096)
   this.length=0
  }
  push(a,b,c,d,e,f,g,h,i){
   let n=this.length
   if(n+9>this.data.length){
    const larger=new this.data.constructor(this.data.length*2)
    larger.set(this.data)
    this.data=larger
   }
   const v=this.data
   v[n++]=a;v[n++]=b;v[n++]=c;v[n++]=d;v[n++]=e;v[n++]=f
   if(arguments.length>=7)v[n++]=g
   if(arguments.length===9){v[n++]=h;v[n++]=i}
   this.length=n
  }
  view(){return this.data.subarray(0,this.length)}
 }
 const dust=[],fixed=[],flora=[]
 const skin=new Stream(),indices=new Stream(Uint16Array),indexBuffer=gl.createBuffer()
 const pts=new Stream(),glows=new Stream(),moving=new Stream()
 const mul=(rgb,k)=>[rgb[0]*k,rgb[1]*k,rgb[2]*k]
 const vertex=(arr,xyz,color,r=0)=>arr.push(xyz[0],xyz[1],xyz[2],color[0],color[1],color[2],r)
 function tri(arr,a,b,c,base,tone=1){
  const color=mul(base,tone)
  vertex(arr,a,color);vertex(arr,b,color);vertex(arr,c,color)
 }
 function stalk(arr,root,tip,w,col){
  const [x,y,z]=root,[a,b,c]=tip
  tri(arr,[x-w,y,z],[x+w,y,z],[a+w*.55,b,c],col)
  tri(arr,[x-w,y,z],[a-w*.55,b,c],[a+w*.55,b,c],col,.92)
  tri(arr,[x,y-w,z],[x,y+w,z],tip,col,1.15)
 }
 function fan(x,y,z,h,a,level,color){
  const b=a+.4*(rnd()-.5)
  const tip=[x+h*Math.sin(b),y+(rnd()-.5)*h*.7,z-h*Math.cos(b)]
  stalk(fixed,[x,y,z],tip,level*.63+.65,mul(color,1-level*.085))
  if(level){
   fan(...tip,h*(.65+rnd()*.3),b-.32-rnd()*.4,level-1,color)
   fan(...tip,h*(.65+rnd()*.3),b+.3+rnd()*.39,level-1,color)
  }else vertex(flora,tip,color,2+rnd()*3)
 }
 function stone(x,y,z,r,h,n){
  const base=[.055+rnd()*.035,.16+rnd()*.07,.20+rnd()*.064]
  let prev
  for(const [j,s] of [[0,1.14],[.5,.92],[.84,.74],[1,.33],[1.04,0]]){
   const ring=[]
   for(let i=0;i<n;i++){
    const a=i*TAU/n+j*.32,k=r*s*(.86+rnd()*.26)
    ring.push([x+k*Math.cos(a),y+k*Math.sin(a),z-h*j+s*h*.18*(rnd()-.5)])
   }
   if(prev)for(let i=0;i<n;i++){
    const l=(i+1)%n,t=(.43+.47*rnd()+.2*Math.cos(i*TAU/n))*j
    tri(fixed,prev[i],prev[l],ring[l],base,t)
    tri(fixed,prev[i],ring[i],ring[l],base,t+.23)
   }
   prev=ring
  }
 }
 // All static structure is actual geometry. The darker background ridges
 // in the water shader are distant scenery outside the simulation.
 for(const [x,y,r] of world.rocks){
  const elevation=129+57*rnd()
  stone(x,y,550,r,elevation,9)
  for(let j=0;j<7;j++){
   const a=rnd()*TAU
   stone(x+Math.cos(a)*r,y+Math.sin(a)*r,550,r*(.25+rnd()*.7),25+rnd()*86,7)
  }
  if(rnd()<.72)fan(x,y,557-elevation,12+16*rnd(),rnd()-.5,3,rnd()<.32?[.98,.48,.36]:[.12,.62,.56])
 }
 for(let i=0;i<175;i++){
  const before=fixed.length
  const x=rnd()*W,y=rnd()*720
  stone(x,y,568,8+34*rnd(),34+36*rnd(),7)
  if(i%3===0){
   const col=rnd()<.5?[.075,.42,.39]:[.1,.31,.37]
   for(let j=0;j<6;j++){
    const stem=fixed.length
    let root=[x+rnd()*25,y,547]
    const h=45+75*rnd()
    for(let k=0;k<7;k++){
     const tip=[root[0]+3*Math.sin(k*.65+i)+j-2.5,root[1]+Math.cos(j)*5,root[2]-h/7]
     stalk(fixed,root,tip,3.3-k*.35,mul(col,.48+k*.08))
     root=tip
    }
    if(mobile&&j%2)fixed.length=stem
   }
  }
  if(mobile&&i%3!==0&&i%2)fixed.length=before
 }
 const coastEnd=fixed.length
 // Low distant shelves extend the archipelago past the swimming area.
 // Keep their detail subdued so rock silhouettes never hide a resident.
 for(let j=0;j<96;j++){
  const start=fixed.length
  const a=j*2.39996
  const x=W/2+(W/2+210+rnd()*110)*Math.cos(a)
  const y=360+(568+rnd()*100)*Math.sin(a)
  stone(x,y,607,40+38*rnd(),45+27*rnd(),7)
  if(mobile&&j%2)fixed.length=start
 }
 for(let i=0;i<3000;i++){
  const a=.32+.72*rnd()
  vertex(dust,[rnd()*(W+290)-140,rnd()*990-120,rnd()*690-75],[.47*a,.96*a,.88*a],1+rnd()*4)
 }
 // Keep the bottom below the deepest swimming level. A broad shelf
 // extends past all four edges so the camera never sees a tank seam.
 const bed=[],localBed=[]
 function sand(x,y){
  const depth=548+4*Math.sin(x*.024+y*.009)+3*Math.cos(y*.042)+1.5*Math.sin(x*.14+y*.08)
  const lit=.8+.16*Math.sin(y*.053+x*.009)+.08*Math.cos(x*.045)
  return [[x,y,depth],[.095*lit,.248*lit,.242*lit]]
 }
 let rim
 for(let j=-9;j<=33;j++){
  const row=[]
  for(let i=-9;i<=W/30+9;i++)row.push(sand(i*30,j*30))
  if(rim)for(let i=1;i<row.length;i++){
   for(const [xyz,rgb] of [rim[i-1],rim[i],row[i],rim[i-1],row[i],row[i-1]]){
    vertex(bed,xyz,rgb)
    if(i>9&&i<=W/30+9&&j>0&&j<=24){
     const [x,y]=xyz
     const [pt,col]=sand(x%W,y%H)
     vertex(localBed,[x,y,pt[2]],col)
    }
   }
  }
  rim=row
 }
 const seabed=upload(bed),loopBed=upload(localBed)
 // Sort static triangles into bounded patches once. Skip a patch
 // entirely if the camera cannot see its projected bounds.
 function patches(data){
  const groups=new Map()
  for(let i=0;i<data.length;i+=21){
   const id=i>=coastEnd?'rim':Math.floor(data[i]/210)+32*Math.floor(data[i+1]/180)
   if(!groups.has(id))groups.set(id,{vertices:[],x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity,z0:Infinity,z1:-Infinity})
   const group=groups.get(id)
   for(let k=i;k<i+21;k+=7){
    const x=data[k],y=data[k+1],z=data[k+2]/3
    group.x0=Math.min(group.x0,x);group.x1=Math.max(group.x1,x)
    group.y0=Math.min(group.y0,y);group.y1=Math.max(group.y1,y)
    group.z0=Math.min(group.z0,z);group.z1=Math.max(group.z1,z)
    for(let j=k;j<k+7;j++)group.vertices.push(data[j])
   }
  }
  let at=0
  const regions=[]
  for(const [key,b] of groups){
   const start=at/7
   for(const v of b.vertices)data[at++]=v
   regions.push({rim:key==='rim',start,end:at/7,x:(b.x0+b.x1)*.5,y:(b.y0+b.y1)*.5,z:(b.z0+b.z1)*.5,
    dx:(b.x1-b.x0)*.5,dy:(b.y1-b.y0)*.5,dz:(b.z1-b.z0)*.5})
  }
  return regions
 }
 const regions=patches(fixed)
 function landscape(pose,width,height){
  const {origin,right,down,sx,depth}=pose
  const visible=b=>{
   if(pose.drift){
    if(b.rim)return false
    const x=Math.max(0,Math.abs(wrap(b.x-origin[0],W))-b.dx)
    const y=Math.max(0,Math.abs(wrap(b.y-origin[1],H))-b.dy)
    return x*x+y*y<310*310
   }
   const {x,y}=pose.project(b)
   const radius=v=>sx*(Math.abs(v[0])*b.dx+Math.abs(v[1])*b.dy+Math.abs(v[2])*b.dz*depth)
   return Math.abs(x-width*.5)<width*.5+radius(right)&&Math.abs(y-height*.5)<height*.5+radius(down)
  }
  bindBatch(scene,0)
  let start=-1,end=0
  for(const b of regions){
   if(!visible(b))continue
   if(b.start!==end||start<0){
    if(start>=0)gl.drawArrays(gl.TRIANGLES,start,end-start)
    start=b.start
   }
   end=b.end
  }
  if(start>=0)gl.drawArrays(gl.TRIANGLES,start,end-start)
 }
 const scene=upload(fixed),specks=upload(dust),tips=upload(flora),dynamic=gl.createBuffer()
 // A ridged valve, hinged at the narrow end. Held shells use the same
 // body transform as the mouth, including the phone scale correction.
 function valve(point,placed,stone=false,dest=moving){
  if(stone){
   const tint=Retina.shellColor(placed,true),top=point(.45,-.3,-1.85),base=point(-.5,0,1.55)
   const rim=i=>point(3.6*Math.cos(i*TAU/8),2.85*Math.sin(i*TAU/8),.25*Math.cos(i*3))
   for(let j=0;j<8;j++){
    const a=rim(j),b=rim(j+1)
    tri(dest,top,a,b,tint,.95+.19*Math.cos(j+1))
    tri(dest,base,b,a,tint,.58)
   }
   return
  }
  const tint=Retina.shellColor(placed,false)
  const hinge=point(-2.7,0,.3),top=point(.5,0,-2)
  let prev=point(-1,-3.25,0)
  for(let j=1;j<=10;j++){
   const a=j*Math.PI/10,next=point(-1+4.3*Math.sin(a),-3.25*Math.cos(a),j%2?-.65:0)
   tri(dest,top,prev,next,tint,j%2?1.16:.83)
   tri(dest,hinge,next,prev,tint,.66)
   if(j===1||j===10)tri(dest,top,hinge,j===1?prev:next,tint,.9)
   prev=next
  }
 }
 let shellBuffer,shellKey,shellSize
 function shelves(pool){
  if(!pool.nests.free)for(const b of pool.nests.sites){
   if(pool.nests.kelp){
    for(let j=0;j<20;j++){
     const a=Builder.gate(pool.t)-1.44+2.88*j/19
     const leaf=(r,d,h)=>[b.x+r*Math.cos(a+d),b.y+r*Math.sin(a+d),b.z*3+h]
     const root=leaf(18,0,2),tip=leaf(45+.9*Math.cos(j),.06,-8+3*Math.cos(j))
     const l=leaf(33,-.087,-5),r=leaf(33,.087,-4),color=[.14,.49+.09*Math.cos(j),.38]
     tri(moving,root,l,r,color,.82);tri(moving,tip,r,l,color,1.12)
    }
   }
   const active=b.until>pool.t,tint=active?[.49,1,.78]:[.16,.55,.48]
   const edge=(i,r)=>[b.x+r*Math.cos(i*TAU/24),b.y+r*Math.sin(i*TAU/24),b.z*3+2+Math.cos(i*Math.PI)]
   for(let j=0;j<24;j++){
    const u=edge(j,14),v=edge(j,16),w=edge(j+1,14)
    tri(moving,u,v,w,tint,.85);tri(moving,w,v,edge(j+1,16),tint)
    if(active&&j%3===0)vertex(glows,u,[.12,.48,.27],24)
   }
  }
  const key=pool.nests.objects.map(o=>o.held!=null?'held':[o.x,o.y,o.z,o.size,o.spin,!!o.stone,o.bed!=null||o.author!=null].join(',')).join('|')
  const vertices=key===shellKey?null:[]
  for(const [j,o] of pool.nests.objects.entries())if(o.held==null){
   const a=2.4*j+(o.spin||0),u=Math.cos(a),v=Math.sin(a)
   const size=o.size??1
   if(vertices)valve((x,y,z)=>[o.x+size*(x*u-y*v),o.y+size*(x*v+y*u),o.z*3+size*z],o.bed!=null||o.author!=null,o.stone,vertices)
   vertex(pts,[o.x,o.y,o.z*3-1.5],o.bed==null?(o.stone?[.68,.83,1]:[1,.83,.51]):[.72,1,.88],3.8)
  }
  if(vertices){
   if(shellBuffer)gl.deleteBuffer(shellBuffer)
   shellBuffer=upload(vertices);shellSize=vertices.length;shellKey=key
  }
  if(shellSize)batch(shellBuffer,shellSize,0)
 }
 function fish(c,p,chosen,pose){
  const hunter=p.predation&&c.hunter,g=p.predation&&c.arms
  const style=hunter?g.style:-1
  const color=Retina.fishColor(c,p.predation)
  const sweep=c.imagine?.active?.arm===3
  const phase=(c.stroke??(.31*p.t+c.id*3))+(sweep?p.t*1.12:0),wave=Math.sin(phase),power=sweep?1.35:c.effort??.55
  const detail=chosen||pose.sx>2.2
  const finLift=(.6+power*3.4)*Math.cos(phase)
  // A caudal wave builds in amplitude towards the tail. All attached
  // fins share the same travelling backbone, including in orbit view.
  // During withdrawal the backbone coils into a short circular arc.
  // Rotate each lateral section with its tangent, retaining arc length
  // and the attachment of every fin and body-map marker.
  const recoil=bodyBend(c,p)
  const curl=recoil*(c.id%2?1:-1)*.068
  const bend=x=>x<0?Math.sin(phase+x*.12)*(.9+5.6*power)*(x/23)**2:0
  const a=c.a,co=Math.cos(a),si=Math.sin(a)
  const cr=Math.cos(c.roll||0),sr=Math.sin(c.roll||0)
  const pitch=c.pitch??Math.atan2(c.vz*1.6,1.6),cp=Math.cos(pitch),sp=Math.sin(pitch)
  // Enlarge distant fish uniformly, including the axis toward the camera.
  const look=c.look100??(c.morph100&&LifeHistory.appearance(p,c))
  const size=(hunter?(c.rivalSize??(c.rival?Rivals.size(c):1)):1)*Shadows.scale(c,hunter)*Math.max(1,.87/pose.sx)*(look?.scale??1)
  const gold=[1,.78,.23],accent=look?color.map((x,i)=>x+(gold[i]-x)*look.tint):color
  const R=pose.right,B=pose.down,stretch=3/pose.depth
  function pt(f,l,h){
   if(style===3)f*=1.23
   l+=bend(f)*(1-.85*recoil)
   if(curl&&f<0){
    const angle=f*curl,r=1/curl-l
    f=r*Math.sin(angle)
    l=1/curl-r*Math.cos(angle)
   }
   if(c.bank){
    const side=l*cr-h*sr
    h=l*sr+h*cr;l=side
   }
   const k=f*cp-h*sp
   const x=k*co-l*si,y=k*si+l*co,z=h*cp+f*sp
   return [c.x+size*x,c.y+size*y,c.z*3+size*z*stretch]
  }
  if(c.nest?.load!=null){
   const size=p.nests.objects[c.nest.load].size??1
   valve((x,y,z)=>pt(13+x*size,y*size,z*size),false,p.nests.objects[c.nest.load].stone)
  }
  // Narrow edges have a stable thickness even when viewed end-on.
  function ray(from,to,width,col){
   const dx=to[0]-from[0],dy=to[1]-from[1],dz=(to[2]-from[2])/stretch
   const u=dx*R[0]+dy*R[1],v=dx*B[0]+dy*B[1]+dz*B[2]
   const k=width*size/Math.max(.05,Math.hypot(u,v))
   const edge=(point,s)=>point.map((n,i)=>n+s*k*(u*B[i]-v*R[i])*(i===2?stretch:1))
   const a=edge(from,1),b=edge(from,-1),c=edge(to,1),d=edge(to,-1)
   tri(moving,a,b,c,col);tri(moving,b,c,d,col)
  }
  if(c.pain&&(chosen||pose.portrait)){
   c.pain.levels.forEach((v,i)=>{
    if(v>.05)vertex(glows,pt(...Pain.sites[i]),[v,.26*v,.08*v],22+18*v)
   })
  }
  const center=pt(0,0,0)
  if(!pose.portrait)vertex(glows,center,mul(color,chosen ? .46:.31),chosen?74:54)
  if(hunter){
   // A swept dorsal sail, a jagged reef crest or a flexible photophore.
   if(style===1){
    for(let j=-7;j<6;j+=3)tri(moving,pt(j+3,0,-3),pt(j-3,0,-10-wave),pt(j-1,0,-3),color,1.2)
   }else if(style===2){
    const bulb=pt(16+wave,0,-10+2*wave),light=[.4,1,.97]
    let stem=pt(3,0,-5)
    for(let j=1;j<=10;j++){
     const t=j/10
     const next=pt(3+5*t+8*t*t+t*wave,0,-5-27*t+t*t*(22+2*wave))
     ray(stem,next,.29-.14*t,color)
     stem=next
    }
    if(arms.lit(c)){
     const power=Math.sqrt(c.patient?.power??1)
     vertex(pts,bulb,light,(8+wave)*power)
     vertex(glows,bulb,light,power*(pose.portrait?25:65+15*wave))
    }else vertex(pts,bulb,color,4)
   }
  }else if(g){
   const flaring=c.flare>p.t
   if(flaring||c.alarm)vertex(glows,center,flaring?[1,.7,.16]:[.1,.74,1],flaring?84:46)
   for(let j=0;j<Math.floor(g.spines*6);j++){
    const x=6-j*2
    tri(moving,pt(x-2,0,-4),pt(x,0,-4),pt(x-3,0,-6-g.spines*(flaring?12:5)),[.78,1,.88])
   }
  }
  // The body section follows a rounded head, a tapered lateral line
  // and a narrow caudal peduncle. Inherited traits vary its proportions.
  if((c.lastReaction??Tasting.last(c))?.spit)Forage.jet(c,(x,y,z,r)=>vertex(pts,pt(x,y,z),[.63,.92,1],r))
  const feeding=p.relearning?Forage.gape(c):0
  const gape=detail?mouthOpening(c,feeding):feeding,full=p.relearning?c.gut.full:0
  const girth=style===3?.76:style===1?1.18:style===2?1.27:style===0 ? .9:.89+.2*c.g[1]
  const width=style===3?.68:style===1?1.08:style===2 ? .98:.78+.12*c.g[0]
  const pattern=c.family%4
  const sections=detail?[[11.8,0],[11.25,1.3],[10,2.7],[8,4.45],[5,5.9],[2,6.6],[-1,6.35],[-4,5.6],[-7,4.32],[-10,2.6],[-13,1.45],[-16,1.05]]:
   [[11.8,0],[10,2.7],[7,5],[2,6.6],[-4,5.6],[-10,2.6],[-16,1.05]]
  const segments=pose.portrait?32:detail?16:8
  // Share positions through the ring. Tint varies continuously from
  // the dark dorsal surface through an iridescent flank to a pale belly.
  const belly=color.map(n=>.54+.46*n)
  if(pose.portrait){
   // Smooth longitudinal contour for isolated portraits.
   const original=sections.slice()
   for(let j=sections.length-2;j>=0;j--){
    const [x,r]=sections[j],[x1,r1]=sections[j+1]
    const slope=k=>(original[k+1][1]-original[k-1][1])/(original[k+1][0]-original[k-1][0])
    const start=j?slope(j):(r1-r)/(x1-x)
    const end=j+2<original.length?slope(j+1):(r1-r)/(x1-x)
    sections.splice(j+1,0,[(x+x1)*.5,(r+r1)*.5+(x1-x)*(start-end)*.125])
   }
  }
  // Flush before a new animal could overflow WebGL 1's 16-bit indices.
  if(skin.length/9+sections.length*segments>65535)draw(skin,-1)
  let prev
  for(const [x,r] of sections){
   const ring=skin.length/9
   for(let j=0;j<segments;j++){
    const ang=j*TAU/segments,v=Math.sin(ang),side=Math.cos(ang)
    // Stomach expansion is localized behind the pectoral fins.
    const bellyLift=v>0?(full+4*(look?.belly||0))*v*Math.max(0,1-((x+2)/6)**2):0
    const drop=v>0&&x>7?gape*v*(x-7)*.31:0
    const xyz=pt(x,side*width*r*(1+.06*bellyLift),v*girth*r+1.35*bellyLift+drop)
    const mix=Math.min(1,Math.max(0,(v-.12)*1.46))
    const shine=Math.exp(-((v+.49)**2)*16)*.27
    const tone=.96-.29*v*v-.065*v
    const channel=i=>(color[i]*(1-mix)+belly[i]*mix)*tone+shine*(i===0 ? .57:.92)
    skin.push(xyz[0],xyz[1],xyz[2],channel(0),channel(1),channel(2),pattern,x,v)
   }
   if(prev!==undefined)for(let j=0;j<segments;j++){
    const k=(j+1)%segments
    indices.push(prev+j,prev+k,ring+j,prev+k,ring+k,ring+j)
   }
   prev=ring
  }
  // Striated rays joining a curved fan at the tail and the paired
  // pectoral fins. The distal edge lags the raised leading edge.
  function fin(base,outline,shade){
   for(let j=1;j<outline.length;j++){
    const edge=outline[j-1],next=outline[j]
    tri(moving,base,edge,next,accent,shade*(j%2?1:.86))
    if(detail){
     ray(edge,next,.09+(look?.tint||0)*.17,look?.tint>.28?gold:mul(belly,.89))
     if(j>1)ray(base,edge,.049,mul(belly,.95))
    }
   }
  }
  const finType=!hunter&&p.anemones?.fins?c.anemone.fin.tail:null
  const tail=(5.7+c.g[0]*3.4)*(1+.3*(look?.flash||0))
  const swing=power*.65*Math.sin(phase-2.1)
  for(const sign of [-1,1]){
   const ridge=pt(-13.3,0,sign*1.2),fork=pt(finType===0?-17:-19,swing,0)
   // A rounded web and a deeply divided fin ride the same backbone.
   const outline=finType===1?[ridge,pt(-17,0,sign*tail*.52),pt(-20,swing,sign*tail*.86),
    pt(-23,1.3*swing,sign*tail*.83),pt(-25,1.45*swing,sign*tail*.63),
    pt(-26,1.55*swing,sign*tail*.36),pt(-26.5,1.6*swing,0)]:
    [ridge,pt(-17,0,sign*tail*.44),pt(-21,swing,sign*tail*.85),
    pt(-25,1.5*swing,sign*tail),pt(-23,swing,sign*tail*.64),pt(-21,swing,sign*tail*.27),fork]
   fin(pt(-15,0,0),outline,1.08)
   if(finType!=null&&detail)for(let j=2;j<outline.length;j++){
    const root=pt(-15,0,0),edge=outline[j]
    const mid=edge.map((x,i)=>root[i]+.8*(x-root[i]))
    ray(mid,edge,.18,[1,.82,.43])
   }
   const root=pt(2.5,sign*width*6.3,1.5)
   const reach=finReach(c,sign),span=sign*(9+c.g[2]*5+reach*3)
   const tip=pt(-9+20*reach,span,finLift+1.3)
   fin(root,[pt(-2+6*reach,sign*6.5,1),pt(-6+12*reach,.84*span,finLift*.5+.4),tip,
    pt(-8+21*reach,span*.93,finLift+3.1),pt(-6+16*reach,span*.78,finLift*.64+4.1),pt(-1+6*reach,sign*5,3.6)],.92)
   // Dark seam behind the moving operculum. Distress warms the gill.
   const pump=c.body?(.5+.5*Math.sin(c.body.phase))*(.24+.84*c.body.breath):.25
   const red=c.body?.distress||0
   const cheek=pt(5.6,sign*width*6.02,-.1)
   let previous,outer
   const steps=detail?10:4
   for(let j=0;j<=steps;j++){
    const t=2*j/steps-1,f=t*t
    const x=2.85+1.97*f
    const y=sign*(width*(6.82-1.49*f)+pump*.46*(1-f))
    const h=girth*t*3.18
    const edge=pt(x,y,h),lip=pt(x-(.36+pump*.58)*(1-f),y*1.016,h)
    if(previous){
     const inner=[.25+.65*red,.067,.105]
     tri(moving,previous,edge,lip,inner);tri(moving,outer,lip,previous,inner)
     tri(moving,cheek,previous,edge,color,1.02-.18*t)
     if(detail)ray(previous,edge,.052,mul(belly,1.16))
     if(pose.portrait&&j>1&&j<steps&&pump>.2){
      const mid=pt(x-(.27+.45*pump)*(1-f),y*1.022,h+.08)
      ray(edge,mid,.05,[.47+.33*red,.14,.16])
     }
    }
    previous=edge;outer=lip
   }
   if(red>.08)vertex(glows,cheek,[red*.66,.05,.03],12+pump*6)
   if(p.shadows||!hunter&&Markings.modes[p.anemones?.mode]){
    const mark=Markings.pattern(c.id)
    for(let i=0;i<5;i++){
     const r=[6.2,6.6,6.1,5.25,3.8][i]
     vertex(pts,pt(4-i*3,sign*width*r,-.4*girth*r),Markings.colors[Markings.pigment(mark,i)],2.45*size)
    }
   }
   const eye=pt(7.34,sign*(4.78*width+.28),-1.05*girth)
   const view=pose.near,facing=sign*(co*view[1]-si*view[0])
   // A convex cornea projects slightly above the cheek. Advance the
   // near eye along the sight line to keep the iris clear of the mesh.
   if(facing>0)for(let i=0;i<3;i++)eye[i]+=view[i]*size*1.5*facing
   vertex(pts,eye,hunter?[1,.7,.23]:[.96,1,.76],hunter?-4.24:-3.63)
   if(detail||feeding>.1){
    const accent=mul(belly,1.08)
    if(!p.shadows&&(hunter||!Markings.modes[p.anemones?.mode]))for(let j=0;j<6;j++){
     const x=-2.5-1.92*j,r=6.08-.49*j-.075*j*j
     vertex(pts,pt(x,sign*width*r,-r*.34*girth),accent,.88-j*.061)
    }
    const corner=pt(7.9,sign*width*4.44,.92*girth)
    const lip=pt(11.86+.36*gape,sign*.23,(.42-.54*gape)*girth)
    const chin=pt(10.75,sign*2.07*width,girth*(1.64+.17*wave+1.55*gape))
    tri(moving,corner,lip,chin,mul(color,.37-.2*gape))
    if(gape>0){
     const jaw=pt(11.92,sign*.32,girth*(.7+1.59*gape))
     tri(moving,lip,chin,jaw,[.28,.075,.08])
     ray(jaw,chin,.17,belly)
    }
    tri(moving,corner,chin,pt(8,sign*width*3.8,girth*2.78),belly,.82)
    if(hunter){
     for(let j=0;j<3;j++){
      const root=pt(8.35+j*.96,sign*width*(4.13-j*1.12),.87-.15*j)
      const tooth=pt(8.59+j*.96,sign*width*(4.03-j*1.12),1.46-.12*j)
      tri(moving,root,tooth,pt(8.88+j*.96,sign*width*(3.62-j*1.12),.77-.15*j),[.99,.98,.82])
     }
    }
   }
   if(!hunter){
    const feeler=pt(12+6*c.g[1],sign*5.5,-4.3+.55*wave)
    ray(pt(6,sign*2,-2),feeler,.1,mul(color,.91))
    vertex(pts,feeler,belly,.87)
   }
  }
  if(style===3){
   fin(pt(-5,0,-3),[pt(-1,0,-4),pt(-7,0,-10),pt(-8,0,-5),pt(-10,0,-3)],1.1)
   for(const side of [-1,1])ray(pt(6,side*3.6,-1),pt(-9,side*2.7,-1),.48,[.76,.98,1])
  }else if(style===0){
   const sail=[pt(4,0,-5.6),pt(1,0,-9),pt(-3,.1,-12),pt(-7,.33,-13.7),
    pt(-6.2,.1,-10),pt(-6.7,0,-8),pt(-8.7,0,-6),pt(-10.5,0,-4),pt(-11,0,-2)]
   fin(pt(-2,0,-4),sail,1.03)
  }else if(!hunter){
   fin(pt(-3,0,-3),[pt(3,0,-5),pt(0,0,-7.5),pt(-4,0,-8.7),pt(-6,0,-6),pt(-10,0,-2)],.94)
  }
  fin(pt(-5,0,3),[pt(-4,0,5),pt(-9,0,6.6),pt(-8.5,0,4.8),pt(-11,0,2)],.94)
  if(c.due)vertex(glows,pt(-3,0,1),[1,.52,.12],38)
 }
 function bindBatch(buffer,type){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  const stride=type===-1?9:7
  attribute(geo,'pos',3,stride*4,0);attribute(geo,'rgb',3,stride*4,12);attribute(geo,'radius',1,stride*4,24)
  if(type===-1)attribute(geo,'uv',2,stride*4,28)
  gl.uniform1f(uni(geo,'kind'),type)
  return stride
 }
 function batch(buffer,n,type){
  const stride=bindBatch(buffer,type)
  if(type===-1){
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer)
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.view(),gl.STREAM_DRAW)
   gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
   gl.disableVertexAttribArray(loc(geo,'uv'))
   indices.length=skin.length=0
  }else gl.drawArrays(type>0?gl.POINTS:gl.TRIANGLES,0,n/stride)
 }
 function draw(data,type){
  if(!data.length)return
  gl.bindBuffer(gl.ARRAY_BUFFER,dynamic)
  gl.bufferData(gl.ARRAY_BUFFER,data.view(),gl.STREAM_DRAW)
  batch(dynamic,data.length,type)
 }
 // One rest mesh per stand. Only the current and growth uniforms change.
 // Radius carries the fraction of the way up a blade for this material.
 const stands=[]
 function canopy(pool,pose,ratio){
  const beds=pool.forest?.beds||[],light=pose.light
  while(stands.length>beds.length){const old=stands.pop();if(old)gl.deleteBuffer(old.buffer)}
  for(const [i,b] of beds.entries()){
   if(!visibleBed(b,pose,canvas.width/ratio,canvas.height/ratio))continue
   const key=[light,b.x,b.y,b.top,b.radius,b.kind,b.bank?.a,b.bank?.b,b.bank?.h].join(',')
   let stand=stands[i]
   if(stand?.key!==key){
    if(stand)gl.deleteBuffer(stand.buffer)
    const vertices=[],rest={...b,mass:1}
    const color=b.bank?[.38,.85,.46]:Kelp.colors[b.kind],steps=light?5:10
    fronds({t:0,forest:{beds:[rest]}},(_,curve,angle,j)=>{
     let root=curve(0)
     for(let k=1;k<=steps;k++){
      const t=k/steps,tip=curve(t),a=angle+k*2.52,shade=.23+.53*t
      const first=vertices.length
      stalk(vertices,root,tip,1.75-t,mul(color,shade*.74))
      const breadth=b.bank?2:b.kind===1?6:b.kind===0?3:2
      const span=(b.bank?6:b.kind===1?15:9)*(1-.45*t)
      const end=[tip[0]+span*Math.cos(a),tip[1]+span*Math.sin(a),tip[2]-5]
      const ridge=[tip[0]-breadth*Math.sin(a),tip[1]+breadth*Math.cos(a),tip[2]+5]
      tri(vertices,root,ridge,end,color,shade)
      tri(vertices,root,tip,end,color,shade*.63)
      for(let v=first;v<vertices.length;v+=7){
       const height=vertices[v+2]===root[2]?k-1:k
       vertices[v+6]=height/steps*(1-.43*j/11)
      }
      root=tip
     }
    },null,true)
    stand=stands[i]={key,buffer:upload(vertices),size:vertices.length}
   }
   const base=Kelp.bottom(b),top=Kelp.crown(b)
   const current=(key,z)=>{
    const flow=pool.hydro?Hydro.water(pool,{x:b.x,y:b.y,z}):pool.anticipation?Habitat.water(pool,b,z):{x:0,y:0}
    gl.uniform2f(uni(geo,key),25*Math.tanh(1.4*flow.x),25*Math.tanh(1.4*flow.y))
   }
   current('lowerFlow',(base+top)*.5);current('upperFlow',top)
   gl.uniform1f(uni(geo,'shrink'),top-b.top)
   batch(stand.buffer,stand.size,-.25)
  }
 }
 // Soft footprints lie just above the sand. A higher swimmer casts a
 // broader, fainter shadow downstream of the angled light.
 const shadeMesh=new Stream()
 function shadows(pool,pose){
  shadeMesh.length=0
  const gain=Math.min(1,-pose.near[2]*3)*(.35+.65*pool.weather.light)
  function ellipse(x,y,a,b,angle,opacity){
   const u=Math.cos(angle),v=Math.sin(angle)
   function corner(i,j){
    shadeMesh.push(x+i*a*u-j*b*v,y+i*a*v+j*b*u,538,i,j,0,gain*opacity)
   }
   corner(-1,-1);corner(1,-1);corner(1,1)
   corner(-1,-1);corner(1,1);corner(-1,1)
  }
  for(const c of pool.cells){
   const height=180-c.z,size=Shadows.scale(c,pool.predation&&c.hunter)*Math.max(1,.87/pose.sx)*(c.look100?.scale??(c.morph100?LifeHistory.appearance(pool,c).scale:1))
   ellipse(c.x+.18*height,c.y+.09*height,20*size+.08*height,6*size+.08*height,c.a,.68/(1+height*.026))
  }
  gl.depthMask(false);draw(shadeMesh,-3);gl.depthMask(true)
 }
 const sunMap=Sunlight.create(gl,program,quad,attribute,uni)
 let wallSource,wallBuffer,wallSize,terrainKey
 function terrain(pool,light){
  const walls=pool.ledges?.walls
  if(wallSource!==walls){
   wallSource=walls
   const key=JSON.stringify([walls,pool.ledges?.relief])
   if(terrainKey!==key){
    terrainKey=key
    if(wallBuffer)gl.deleteBuffer(wallBuffer)
    const faces=[]
    for(const wall of walls||[])for(const face of reefMesh(wall))tri(faces,...face)
    if(pool.ledges?.relief)for(const face of reliefMesh(pool.ledges.relief))tri(faces,...face)
    wallBuffer=upload(faces);wallSize=faces.length
   }
  }
  sunMap.update(terrainKey,light,bind=>{
   bind(scene);gl.drawArrays(gl.TRIANGLES,0,fixed.length/7)
   if(wallSize){bind(wallBuffer);gl.drawArrays(gl.TRIANGLES,0,wallSize/7)}
   bind(seabed);gl.drawArrays(gl.TRIANGLES,0,bed.length/7)
  })
 }
 function paint(pool,pose,ratio,selected){
  const effects=pose.portrait?[0,1,1,0]:pose.effects||[1,1,1,1]
  terrain(pool,pose.light)
  gl.viewport(0,0,canvas.width,canvas.height)
  const time=(pool.displayTime??pool.t)*.018,sun=pool.weather.light
  const light=pose.light
  gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST)
  gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT)
  beginBackdrop(light?3:2)
  gl.useProgram(sky)
  sunMap.bind(sky,effects)
  gl.uniform1f(uni(sky,'cruise'),+!!pose.drift)
  gl.bindBuffer(gl.ARRAY_BUFFER,quad)
  attribute(sky,'position',2,0,0)
  const worldAxis=(v,k)=>[v[0]*k,v[1]*k,v[2]*k/pose.depth]
  gl.uniform3fv(uni(sky,'toward'),worldAxis(pose.near,1))
  gl.uniform1f(uni(sky,'samples'),pose.economy?2:light?3:5)
  gl.uniform3fv(uni(sky,'centre'),worldAxis(pose.origin,1))
  gl.uniform3fv(uni(sky,'across'),worldAxis(pose.right,canvas.width/(ratio*pose.sx)))
  gl.uniform3fv(uni(sky,'below'),worldAxis(pose.down,canvas.height/(ratio*pose.sy)))
  gl.uniform1f(uni(sky,'time'),time);gl.uniform1f(uni(sky,'sun'),sun)
  gl.uniform1f(uni(sky,'shade'),pool.basin?.kind===5?1:pool.basin?.i||0)
  gl.uniform1f(uni(sky,'tilt'),-pose.near[2])
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.viewport(0,0,canvas.width,canvas.height)
  gl.useProgram(composite)
  attribute(composite,'position',2,0,0)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.useProgram(geo)
  sunMap.bind(geo,effects)
  gl.uniform1f(uni(geo,'cruise'),+!!pose.drift)
  gl.uniform2f(uni(geo,'screenSize'),canvas.width,canvas.height)
  const {right,down,near,origin,sx,sy}=pose
  const scale=ratio*Math.max(.75,Math.sqrt(sx*sy))
  gl.uniform3fv(uni(geo,'right'),mul(right,2*ratio*sx/canvas.width))
  gl.uniform3fv(uni(geo,'down'),mul(down,2*ratio*sy/canvas.height))
  gl.uniform3fv(uni(geo,'nearby'),near)
  gl.uniform3fv(uni(geo,'origin'),origin)
  gl.uniform1f(uni(geo,'time'),time);gl.uniform1f(uni(geo,'scale'),scale)
  gl.uniform1f(uni(geo,'depth'),pose.depth)
  gl.uniform1f(uni(geo,'light'),sun)
  gl.enable(gl.DEPTH_TEST)
  if(!pose.portrait){
   landscape(pose,canvas.width/ratio,canvas.height/ratio)
   if(wallSize)batch(wallBuffer,wallSize,0)
   if(near[2]<-.002){
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    if(pose.drift)batch(loopBed,localBed.length,-2)
    else batch(seabed,bed.length,-2)
    shadows(pool,pose)
    gl.disable(gl.BLEND)
   }
   skin.length=moving.length=pts.length=glows.length=0
   if(!pose.economy)waterSpecks(pool,light,o=>vertex(pts,[o.x,o.y,3*o.z],[.31,.67,.68],3.6))
   if(pool.film&&pool.film.mode!=='off')for(const o of pool.film.beds){
    if(!Grazing.ripe(pool,o))continue
    reefBlades(pool,o,null,(a,b,tip)=>{
     tri(moving,a,b,tip,[.52,.91,.25],.87)
     vertex(pts,tip,[.82,1,.38],2.6)
    })
   }
   canopy(pool,pose,ratio)
   gardenFans(pool,(a,b,w)=>stalk(moving,a,b,w,[.88,.39,.24]))
   rosettes(pool,(a,b,color)=>stalk(moving,a,b,1.1,mul(color,.49)),
    (o,color,r)=>vertex(pts,o,mul(color,.58+.42*r),2.2+1.5*r))
   thicketArms(pool,light,(a,b,w)=>stalk(moving,a,b,w,[.13,.43,.43]))
   tailWaves(pool,light,(o,color,r,v)=>vertex(pts,o,mul(color,v),r))
   reefBlooms(pool,light,(o,color,r,v)=>vertex(pts,o,mul(color,v),r),
    (a,b,c,color)=>tri(moving,a,b,c,color,.53))
   if(!pose.economy)springMist(pool,light,(o,gain,r)=>{
    const point=[o.x,o.y,o.z*3],tint=mul([1,.77,.31],gain)
    vertex(pts,point,tint,r)
    if(r>4)vertex(glows,point,mul(tint,.39),31)
   })
   if(!light)grains(pool,light,(o,col,r,gain)=>vertex(glows,[o.x,o.y,o.z*3],mul(col,gain),r))
   // Recently moved deposits and hollows appear just above the sand.
   if(pool.silt)for(let i=0;i<Silt.n;i++){
    const amount=pool.silt.sand[i]-1
    if(Math.abs(amount)<.05)continue
    const {x,y}=Silt.center(i)
    const col=amount>0?[.38,.34,.19]:[.044,.12,.16]
    const high=536-Math.min(9,amount*5)
    for(let j=0;j<8;j++){
     const edge=k=>[x+14*Math.cos(k*.785398),y+14*Math.sin(k*.785398),537]
     tri(moving,[x,y,high],edge(j),edge(j+1),col,.72+.22*Math.cos(j*.78))
    }
   }
   if(pool.nests)shelves(pool)
   // At high magnification, avoid tessellating offscreen residents.
   const margin=85*scale/ratio
   for(const c of pool.cells)if(c!==selected){
    const {x,y}=pose.project(c)
    if(x < -margin||y < -margin||x>canvas.width/ratio+margin||y>canvas.height/ratio+margin)continue
    fish(c,pool,false,pose)
   }
   // Keep individual food particles, no full-volume glow pass.
   if(pool.web?.shoal)for(const c of pool.web.shoal.fish){
    const {x,y}=pose.project(c)
    if(x< -18||y< -18||x>canvas.width/ratio+18||y>canvas.height/ratio+18)continue
    Forage.silver(c,pool.t,(a,b,d,tint,s)=>tri(moving,a,b,d,tint,s),pose.depth,sx<1)
    vertex(glows,[c.x,c.y,c.z*3],[.12,.26,.32],24)
   }
   for(const f of pool.food){
    const col=Retina.foodColor(f)
    const xyz=[f.x,f.y,f.z*3]
    if(f.sifted!=null)vertex(glows,xyz,[.86,.46,.06],43)
    if(f.look!=null&&pose.sx>1.35){
     const pos=pose.project(f)
     if(pos.x< -margin||pos.x>canvas.width/ratio+margin||pos.y< -margin||pos.y>canvas.height/ratio+margin)continue
     const k=FoodLooks.list[f.look],ca=Math.cos(f.a),sa=Math.sin(f.a),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),cr=Math.cos(f.roll),sr=Math.sin(f.roll)
     const at=k.points.map(([i,j,h])=>{
      const x=i*f.scale,y=(j*cr-h*sr)*f.scale,z=(j*sr+h*cr)*f.scale,q=x*cp-z*sp
      return [xyz[0]+q*ca-y*sa,xyz[1]+q*sa+y*ca,xyz[2]+x*sp+z*cp]
     })
     for(const [i,j,q,tone] of k.faces)tri(moving,at[i],at[j],at[q],k.rgb,.25+.75*tone)
    }else if(pool.relearning&&(f.pod||f.payload!=null)&&pose.sx>1.35){
     const pos=pose.project(f)
     if(pos.x< -margin||pos.x>canvas.width/ratio+margin||pos.y< -margin||pos.y>canvas.height/ratio+margin)continue
     Forage.visit(f.kind,pose.sx>2.35,Forage.phase(pool,f),...xyz,(a,b,c,tint,s)=>tri(moving,a,b,c,tint,s),f.pod)
    }else vertex(pts,xyz,col,f.bud!=null?5:f.pod?.mysid?5:f.pod?3.3:2.6)
    if(pose.sx>1.35)vertex(glows,xyz,mul(col,.24),f.bud!=null?18:11)
   }
   for(const [x,y] of column.vents){
    vertex(glows,[x,y,492],[1,.32,.09],112)
    for(let j=0;j<19;j++){
     const q=(pool.t+j*13)%110
     vertex(glows,[x+10*Math.sin(q*.15+j),y+j,527-q],[.85,.26,.095],12)
    }
   }
   draw(skin,-1);draw(moving,0)
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
   draw(pts,1);batch(tips,flora.length,1)
   gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE)
   batch(specks,light?dust.length/3:dust.length,3)
   draw(glows,2)
   gl.depthMask(true)
  }else{
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE)
   gl.uniform1f(uni(geo,'scale'),ratio*.62)
   batch(specks,light?dust.length/3:dust.length,3)
   gl.uniform1f(uni(geo,'scale'),scale)
  }
  // Keep a tracked animal visible when a foreground reef crosses the camera.
  if(selected){
   gl.clear(gl.DEPTH_BUFFER_BIT)
   skin.length=moving.length=pts.length=glows.length=0
   fish(selected,pool,true,pose)
   gl.disable(gl.BLEND);draw(skin,-1);draw(moving,0)
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
   draw(pts,1)
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE);draw(glows,2)
  }
 }
 return {paint,backend:'WebGL'}
}

// Keep the same camera, positions, picking and depth physics on devices
// where WebGL is unavailable.
function simpleAquarium(canvas){
 const g=canvas.getContext('2d')
 function paint(pool,pose,ratio,selected){
  const w=canvas.width/ratio,h=canvas.height/ratio
  g.setTransform(ratio,0,0,ratio,0,0)
  const bg=g.createLinearGradient(0,0,0,h)
  const shade=pool.basin?.kind===5?1:pool.basin?.i
  bg.addColorStop(0,shade===4?'#63b996':shade===3?'#7062a2':shade===2?'#bc995a':shade?'#336494':'#39918e');bg.addColorStop(.44,shade===4?'#155654':shade===3?'#1d2452':shade===2?'#1f4e52':shade?'#102e55':'#0b4253');bg.addColorStop(1,'#031322')
  g.fillStyle=bg;g.fillRect(0,0,w,h)
  const dot=(o,size,col)=>{
   const {x,y}=pose.project(o)
   g.fillStyle=col;g.beginPath();g.arc(x,y,size,0,TAU);g.fill()
  }
  if(!pose.portrait){
   waterSpecks(pool,pose.light,o=>dot(o,1.1,'rgba(155,240,237,.55)'))
   for(const [x,y,r] of world.rocks){
    const a=pose.project({x,y,z:135}),b=pose.project({x,y,z:180})
    g.lineWidth=r*pose.sx*1.85;g.lineCap='round';g.strokeStyle='#102d39'
    g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()
   }
   if(pool.ledges)for(const wall of [...pool.ledges.walls,pool.ledges.relief].filter(Boolean)){
    const point=([x,y,z])=>pose.project({x,y,z:z/3})
    const faces=(wall.forms?reliefMesh(wall):reefMesh(wall)).map(([a,b,c,color,l])=>[point(a),point(b),point(c),color,l])
    faces.sort((a,b)=>a[0].d+a[1].d+a[2].d-b[0].d-b[1].d-b[2].d)
    g.save()
    for(const [a,b,c,rgb,light] of faces){
     g.fillStyle=g.strokeStyle='rgb('+rgb.map(v=>Math.round(255*light*v)).join(',')+')'
     g.lineWidth=.55;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.closePath();g.fill();g.stroke()
    }
    g.restore()
   }
   if(pool.film&&pool.film.mode!=='off')for(const o of pool.film.beds){
    if(!Grazing.ripe(pool,o))continue
    reefBlades(pool,o,pose.near,(a,b,tip)=>{
     const end={x:tip[0],y:tip[1],z:tip[2]/3}
     const base=pose.project({x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,z:o.z}),to=pose.project(end)
     g.strokeStyle='#8ecd58';g.lineWidth=1.8
     g.beginPath();g.moveTo(base.x,base.y);g.lineTo(to.x,to.y);g.stroke()
     dot(end,1.5,'#d9fb77')
    })
   }
   fronds(pool,(bed,curve,angle)=>{
    const project=([x,y,z])=>pose.project({x,y,z:z/3})
    const color=bed.bank?'#7ac887':['#90c151','#d89b49','#57cec1'][bed.kind]
    g.save();g.lineWidth=1.6;g.strokeStyle=color;g.globalAlpha=.5
    let root=project(curve(0))
    const steps=pose.light?6:10
    for(let k=1;k<=steps;k++){
     const t=k/steps,point=curve(t),tip=project(point),side=Math.cos(angle+k*2.52)
     g.beginPath();g.moveTo(root.x,root.y);g.lineTo(tip.x,tip.y)
     g.lineTo(tip.x+side*pose.sx*(bed.kind===1?15:9),tip.y-4);g.stroke()
     if(!bed.bank&&t>.6&&bed.kind===2)dot({x:point[0],y:point[1],z:point[2]/3},2,color)
     root=tip
    }
    g.restore()
   },b=>visibleBed(b,pose,w,h))
   gardenFans(pool,(a,b,width)=>{
    const project=([x,y,z])=>pose.project({x,y,z:z/3}),u=project(a),v=project(b)
    g.save();g.strokeStyle='#d27455';g.lineWidth=width
    g.beginPath();g.moveTo(u.x,u.y);g.lineTo(v.x,v.y);g.stroke();g.restore()
   })
   const groundPoint=([x,y,z])=>({x,y,z:z/3})
   rosettes(pool,(a,b,color)=>{
    const u=pose.project(groundPoint(a)),v=pose.project(groundPoint(b))
    g.save();g.lineWidth=1;g.strokeStyle='rgba('+color.map(x=>Math.round(x*255)).join(',')+',.65)'
    g.beginPath();g.moveTo(u.x,u.y);g.lineTo(v.x,v.y);g.stroke();g.restore()
   },(o,color,r)=>dot(groundPoint(o),1.1+.7*r,'rgb('+color.map(x=>Math.round(x*255)).join(',')+')'))
   g.save()
   g.strokeStyle='rgba(69,180,160,.52)'
   thicketArms(pool,pose.light,(a,b,w)=>{
    const u=pose.project(groundPoint(a)),v=pose.project(groundPoint(b))
    g.lineWidth=w;g.beginPath();g.moveTo(u.x,u.y);g.lineTo(v.x,v.y);g.stroke()
   })
   g.restore()
   tailWaves(pool,pose.light,(o,color,r,v)=>dot(groundPoint(o),r*.5,'rgba(107,219,237,'+v+')'))
   reefBlooms(pool,pose.light,(o,color,r,v)=>dot(groundPoint(o),r*.5,
    'rgba('+color.map(x=>Math.round(x*255)).join(',')+','+v+')'),(a,b,c,color)=>{
     const u=pose.project(groundPoint(a)),v=pose.project(groundPoint(b)),w=pose.project(groundPoint(c))
     g.fillStyle='rgba('+color.map(x=>Math.round(x*255)).join(',')+',.55)'
     g.beginPath();g.moveTo(u.x,u.y);g.lineTo(v.x,v.y);g.lineTo(w.x,w.y);g.fill()
    })
   springMist(pool,pose.light,(o,gain,r)=>dot(o,r/2,'rgba(255,202,94,'+gain+')'))
   if(!pose.light)grains(pool,pose.light,(o,col,r,gain)=>{
    const pt=pose.project(o),radius=r*.5*Math.max(.7,pose.sx)
    const tint=col.map(v=>Math.round(v*255)).join(',')
    const haze=g.createRadialGradient(pt.x,pt.y,0,pt.x,pt.y,radius)
    haze.addColorStop(0,'rgba('+tint+','+gain+')');haze.addColorStop(1,'rgba('+tint+',0)')
    g.fillStyle=haze;g.fillRect(pt.x-radius,pt.y-radius,2*radius,2*radius)
   })
   if(pool.nests){
    if(!pool.nests.free)for(const b of pool.nests.sites){
     if(pool.nests.kelp)for(let j=0;j<20;j++){
      const a=Builder.gate(pool.t)-1.44+2.88*j/19
      g.beginPath()
      for(const [r,d] of [[18,0],[33,-.087],[45,.06],[33,.087]]){
       const pt=pose.project({x:b.x+r*Math.cos(a+d),y:b.y+r*Math.sin(a+d),z:b.z-1})
       g.lineTo(pt.x,pt.y)
      }
      g.fillStyle=j%2?'#308366bb':'#4a9b79bb';g.fill()
     }
     g.beginPath()
     for(let j=0;j<=24;j++){
      const pt=pose.project({x:b.x+15*Math.cos(j*TAU/24),y:b.y+15*Math.sin(j*TAU/24),z:b.z})
      g.lineTo(pt.x,pt.y)
     }
     g.strokeStyle=b.until>pool.t?'#8fffd2':'#468e85';g.lineWidth=1.8;g.stroke()
    }
    for(const [j,o] of pool.nests.objects.entries())if(o.held==null){
     const pt=pose.project(o)
     NestView.shell(g,pt.x,pt.y,j*2.4+(o.spin||0),Math.max(2,3.3*pose.sx*(o.size??1)),o.bed!=null||o.author!=null?'#c2f9de':'#ffcf90',o.stone)
    }
   }
   if(pool.web?.shoal)for(const c of pool.web.shoal.fish)Forage.drawSilver(g,c,pool.t,pose.project,pose.depth)
   for(const f of pool.food)if(pool.relearning&&(f.pod||f.payload!=null)&&pose.sx>1.35){
    const pos=pose.project(f)
    if(pos.x>=-25&&pos.x<w+25&&pos.y>=-25&&pos.y<h+25)
     Forage.paint(g,f.kind,pos.x,pos.y,pose.sx,Forage.phase(pool,f),false,f.pod)
   }else dot(f,f.bud!=null?2.4:f.pod?.mysid?2.4:f.pod?1.7:1.35,f.pod?.mysid?'#ff9863':f.pod?'#6be8ff':f.orchard!=null?'#ffdb76':f.bud!=null?'#52ffbf':['#d9ff8e','#ffbc5f','#ff9ed2'][f.kind])
  }
  for(const c of pool.cells){
   if(pose.portrait&&c!==selected)continue
   const {x,y}=pose.project(c),tip=pose.project({x:c.x+Math.cos(c.a),y:c.y+Math.sin(c.a),z:c.z+(c.pitch==null?c.vz*.2:Math.tan(c.pitch)/3)})
   const hunter=pool.predation&&c.hunter
   const color=hunter?['#ff8064','#ffaf54','#ff608b','#58e4ff'][c.arms.style]:'hsl('+((c.family*51)%360)+' 88% 75%)'
   g.save();g.translate(x,y);g.rotate(Math.atan2(tip.y-y,tip.x-x))
   g.scale(Math.max(.7,pose.sx),Math.max(.7,pose.sx))
   g.fillStyle=color;g.shadowColor=color;g.shadowBlur=c===selected?24:8
   const look=c.look100??(c.morph100&&LifeHistory.appearance(pool,c))
   if(look)g.scale(look.scale,look.scale)
   if(pool.shadows){const size=Shadows.scale(c,hunter);g.scale(size,size)}
   if(hunter){
    if(!pool.shadows)g.scale(1.75,1.75)
    if(c.arms.style===2){
     g.strokeStyle=color;g.lineWidth=1;g.beginPath();g.moveTo(2,0);g.quadraticCurveTo(4,-20,14,-9);g.stroke()
     if(arms.lit(c)){
      g.fillStyle='#8effff';g.beginPath();g.arc(14,-9,2.6*Math.sqrt(c.patient?.power??1),0,TAU);g.fill();g.fillStyle=color
     }
    }else{
     g.beginPath();g.moveTo(-6,0);g.lineTo(-6,-13);g.lineTo(5,0);g.fill()
    }
   }
   g.beginPath();g.ellipse(0,0,10,6+3*(look?.belly||0),0,0,TAU);g.fill()
   const flap=c.imagine?.active?.arm===3?7*Math.sin(pool.t*1.12):Math.sin(c.stroke??pool.t*.3+c.id)*(1+4*(c.effort??.55))
   const recoil=bodyBend(c,pool)
   g.save()
   if(look)g.scale(1,1+.3*look.flash)
   if(recoil){g.translate(-6,0);g.rotate((c.id%2?1:-1)*recoil*1.08);g.translate(6,0)}
   g.beginPath();g.moveTo(-6,0)
   const finType=!hunter&&pool.anemones?.fins?c.anemone.fin.tail:null
   if(finType===1){
    g.quadraticCurveTo(-19,-12+flap,-21,-4+flap)
    g.quadraticCurveTo(-25,12+flap,-14,5+flap)
   }else{
    g.lineTo(-20,-6+flap);g.lineTo(finType===0?-13:-16,flap);g.lineTo(-20,6+flap)
   }
   g.fill()
   if(look){g.fillStyle='rgba(255,200,59,'+look.tint+')';g.fill()}
   g.restore()
   for(const side of [-1,1]){
    const reach=finReach(c,side)
    if(side<0&&!reach&&!c.bank)continue
    g.save()
    if(c.bank){
     const bank=Math.sin(c.roll)
     g.scale(1,.6+.4*Math.cos(c.roll)+side*.42*bank)
     g.globalAlpha=.76+.24*side*bank
    }
    g.beginPath();g.moveTo(2,0)
    g.quadraticCurveTo(1+8*reach,side*6,-7+16*reach,side*(7+flap*.4+4*reach))
    g.quadraticCurveTo(-5+8*reach,side*3,-4,1);g.fillStyle=reach?'#ffebadb0':'#ffffff65';g.fill();g.restore()
   }
   if(c.body){
    g.strokeStyle=c.body.distress>.12?'#ff815e':'#265958';g.lineWidth=.8+c.body.breath
    g.beginPath();g.moveTo(2,-3);g.quadraticCurveTo(-1+Math.sin(c.body.phase),0,2,3);g.stroke()
   }
   if(c.pain&&(c===selected||pose.portrait)){
    c.pain.levels.forEach((v,i)=>{
     if(v<=.05)return
     const [x,y,z]=Pain.sites[i]
     g.fillStyle='rgba(255,109,57,'+v+')'
     g.beginPath();g.arc(.8*x,.8*z+.5*y,2+v*3,0,TAU);g.fill()
    })
   }
   if(pool.shadows||!hunter&&Markings.modes[pool.anemones?.mode]){
    const mark=Markings.pattern(c.id)
    for(let i=0;i<5;i++){
     const color=Markings.colors[Markings.pigment(mark,i)]
     g.fillStyle='rgb('+color.map(x=>Math.round(x*255)).join(',')+')'
     g.beginPath();g.arc(1.75-i*2.26,-2.1,1,0,TAU);g.fill()
    }
   }
   g.fillStyle='#0a3240';g.beginPath();g.arc(5,-2+3*Math.sin(c.roll||0),1.8,0,TAU);g.fill()
   if((c.lastReaction??Tasting.last(c))?.spit){
    g.fillStyle='#bceaff'
    Forage.jet(c,(x,y,z,r)=>{g.beginPath();g.arc(x,z,.56*r,0,TAU);g.fill()})
    g.fillStyle='#0a3240'
   }
   if(c.nest?.load!=null)NestView.shell(g,12,0,1.57,3.6*(pool.nests.objects[c.nest.load].size??1),'#ffcf90',pool.nests.objects[c.nest.load].stone)
   if(c.body||pool.relearning){
    const open=mouthOpening(c,pool.relearning?Forage.gape(c):0)
    g.beginPath();g.moveTo(7,.7);g.lineTo(10,-.5*open);g.lineTo(10,.5+2*open);g.fill()
   }
   g.restore()
  }
 }
 return {paint,backend:'Canvas'}
}
