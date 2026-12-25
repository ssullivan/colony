'use strict'
// Ellipsoidal reef heads, eroded shelves and submerged root curtains.
// Axes are in pond units, with positive z pointing down.
const Relief=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const habitats=[
  ['Coral towers','Isolated coral heads rise from sand. Channels between the towers speed up the tide.',[.94,.41,.27],
   [[73,170,180,38,45,130],[166,74,180,36,34,96],[491,94,180,51,39,123],[675,277,180,40,47,113],[863,626,180,43,41,98],[296,496,180,46,51,139],[293,618,180,33,43,118]]],
  ['Root forest','Hanging roots cast shadows. Dive beneath their tips to pass between clearings.',[.54,.67,.33],
   [[88,194,0,18,49,102],[160,162,0,15,57,75],[237,124,0,17,64,99],[556,204,0,26,79,107],[659,207,0,24,72,76],[783,153,0,18,68,109],[266,507,0,21,72,94],[349,517,0,14,62,73],[803,557,0,23,82,106]]],
  ['Rock shelves','Long shelves step up from the bottom. Swim over their crests or follow the winding channel.',[.94,.66,.3],
   [[151,62,180,116,32,99],[654,236,180,124,36,138],[375,411,180,115,31,106],[260,586,180,100,36,119],[658,666,180,128,36,97]]],
  ['Basalt ravine','Dark, steep spurs form a slalom. The current bends along their sides.',[.55,.39,.88],
   [[77,144,180,37,89,150],[319,404,180,44,84,157],[475,125,180,35,95,142],[635,263,180,30,88,159],[912,490,180,32,95,151],[321,613,180,36,88,153]]],
  ['Seagrass banks','Wide shallow banks shelter the bottom. A spring lifts water between the mounds.',[.25,.88,.67],
   [[119,69,180,89,49,110],[619,212,180,104,67,130],[649,337,180,64,37,91],[233,598,180,108,63,127],[411,410,180,91,35,93],[233,461,180,88,51,110]]]
 ]
 // Two flanking spurs and a spine. The shorter spur closes one
 // channel below the crest. The same solids feed vision and collisions.
 function fork(x,y,side,size=0,direction=1){
  return [[x-5*direction,y,180,30,13,174],
   ...[-1,1].map(d=>[x,y+d*(55+size),180,55,14,174]),
   [x+8*direction,y+side*(28+size/2),180,10,26+size/2,174]]
 }
 function layout(i,seed=null){
  const [name,description,color,forms]=habitats[i]
  const shapes=forms.map(v=>v.slice())
  if(lakeWidth>960)shapes.push(...[
   [[1034,230,180,51,46,140],[1170,125,180,42,44,95],[1126,484,180,45,36,115],[1340,603,180,48,47,143]],
   [[1044,118,0,24,66,109],[1118,202,0,20,83,86],[1179,150,0,16,76,95],[1250,593,0,19,84,105],[1330,560,0,18,69,92]],
   [[1053,141,180,103,42,120],[1256,66,180,112,36,86],[1058,437,180,115,41,130],[1240,604,180,136,43,108]],
   [[1028,189,180,38,116,159],[1120,436,180,37,120,161],[1207,143,180,36,100,149],[1378,573,180,28,91,154]],
   [[1051,290,180,107,75,104],[1180,129,180,108,59,125],[1148,538,180,141,70,110],[1329,632,180,77,53,107]]
  ][i])
  const terrain={name,description,color:color.slice(),forms:shapes}
  if(seed!=null&&(i===0||i===3)){
   const side=Array.from(seed).reduce((n,ch)=>(Math.imul(n,31)+ch.charCodeAt(0))>>>0,0)&1?1:-1
   if(i===0)shapes.push(...fork(415,435,side))
   else shapes.push(...fork(215,565,side),...fork(685,95,-side,2,-1))
   terrain.forks=i===0?1:2
   terrain.description+=i===0?' A split in the southwest reef ends in a blind channel.':' Two split reefs have blind channels on opposite sides.'
  }
  return terrain
 }
 function blocked(terrain,c,dx,dy,dz){
  for(const [x,y,z,a,b,h] of terrain.forms){
   // Choose the periodic image nearest the middle of the sight ray.
   const ox=c.x-x-lakeWidth*Math.round((c.x+dx/2-x)/lakeWidth)
   const oy=c.y-y-720*Math.round((c.y+dy/2-y)/720)
   if(Math.abs(ox)>a+Math.abs(dx)||Math.abs(oy)>b+Math.abs(dy))continue
   const i=ox/a,j=oy/b,k=(c.z-z)/h
   const u=dx/a,v=dy/b,w=dz/h
   const t=Math.max(0,Math.min(1,-(i*u+j*v+k*w)/(u*u+v*v+w*w||1)))
   if((i+t*u)**2+(j+t*v)**2+(k+t*w)**2<=1)return true
  }
  return false
 }
 function resolve(terrain,c,r,pain){
  let hit=false
  for(const [x,y,z,a,b,h] of terrain.forms){
   const dx=c.x-x,dy=c.y-y,dz=c.z-z
   if(Math.abs(dx)>=a+r||Math.abs(dy)>=b+r||Math.abs(dz)>=h+r)continue
   const u=dx/(a+r),v=dy/(b+r),w=dz/(h+r),q=u*u+v*v+w*w
   if(q>=1)continue
   const f=1.00001/Math.sqrt(q||1)
   c.x=x+dx*f;c.y=y+dy*f;c.z=q?z+dz*f:z+(z===0?1:-1)*(h+r+.01)
   if(c.body){
    const nx=u/(a+r),ny=v/(b+r),nz=w/(h+r),d=Math.hypot(nx,ny,nz)||1
    const speed=Math.min(0,(nx*c.body.vx+ny*c.body.vy+nz*c.vz)/d)
    if(pain&&c.pain)pain.strike(c,-nx,-ny,-nz,-speed)
    c.body.vx-=speed*nx/d;c.body.vy-=speed*ny/d;c.vz-=speed*nz/d
   }
   hit=true
  }
  return hit
 }
 function shade(terrain,o){
  for(const [x,y,z,a,b] of terrain.forms)if(!z){
   const d=((o.x-x)/(a+18))**2+((o.y-y)/(b+18))**2
   if(d<1)return .4+.6*d
  }
  return 1
 }
 // Suppress normal flow close to the surface while strengthening
 // the tangential component. This is a local approximation.
 function deflect(terrain,c,flow){
  for(const [x,y,z,a,b,h] of terrain.forms){
   if(Math.abs(c.x-x)>1.8*a||Math.abs(c.y-y)>1.8*b)continue
   const u=(c.x-x)/a,v=(c.y-y)/b,w=(c.z-z)/h
   const gain=Math.min(1,(1.8-Math.sqrt(u*u+v*v+w*w))/.8)
   if(gain<=0)continue
   const nx=u/a,ny=v/b,nz=w/h
   const dot=(nx*flow.x+ny*flow.y+nz*flow.z)/(nx*nx+ny*ny+nz*nz||1)
   flow.x+=gain*(.28*flow.x-1.28*dot*nx)
   flow.y+=gain*(.28*flow.y-1.28*dot*ny)
   flow.z+=gain*(.28*flow.z-1.28*dot*nz)
  }
  return flow
 }
 // Slow the stream against a face and accelerate it through the gap.
 function arch(w,c,flow){
  const x=c.x-w.x,y=Math.abs(c.y-w.y),z=c.z-w.z
  if(Math.abs(x)>=68||y>=119||c.z<=12)return
  const influence=Math.min(1,(68-Math.abs(x))/55,(119-y)/13,(c.z-12)/5)
  const throat=Math.max(0,1-(z/18)**2)*Math.min(1,Math.max(0,(83-y)/12))
  const old=flow.x
  flow.x+=influence*(1.55*throat-1)*old
  flow.z+=.48*old*influence*Math.tanh(x/24)*Math.tanh(z/16)*Math.max(0,1-Math.abs(z)/60)
 }
 return {fork,layout,blocked,resolve,shade,deflect,arch}
})()
if(typeof module!=='undefined')module.exports=Relief
