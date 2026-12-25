'use strict'
// Contact directions enter in world coordinates and are resolved on the
// banked body surface. No identity or material is present in the readout.
const Touch=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const names=['Snout','Tail',...['Head','Trunk','Rear'].flatMap(s=>['left','right','back','belly'].map(k=>s+' · '+k))]
 const zero=()=>Array(14).fill(0)
 const wrap=(x,w)=>x-w*Math.round(x/w)
 function hatch(c,parent,draw){
  const old=parent?.hydro?.touch
  const weights=Array.from({length:42},(_,j)=>Math.max(-1,Math.min(1,
   (old?.weights[j]??0)+(old ? .09 : .55)*(draw()-draw()))))
  c.hydro.touch={weights,raw:zero(),adapt:zero(),signal:zero(),events:0}
 }
 function press(c,x,y,z,load){
  const m=c.hydro?.touch,d=Math.hypot(x,y,z)
  if(!m||!d||load<=0)return
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
  const cr=Math.cos(c.roll||0),sr=Math.sin(c.roll||0)
  const along=x*u+y*v,side=y*u-x*v,vertical=z*cp-along*sp
  const f=(along*cp+z*sp)/d,r=(side*cr+vertical*sr)/d,b=(vertical*cr-side*sr)/d
  const level=Math.min(1,load)
  const put=(j,w)=>{if(w>0)m.raw[j]=Math.max(m.raw[j],level*w)}
  put(f>0?0:1,2*Math.abs(f)-1)
  for(let j=0;j<3;j++){
   const w=Math.max(0,1-Math.abs(1-j-1.6*f))
   put(2+4*j+(r>0?1:0),w*Math.abs(r))
   put(4+4*j+(b>0?1:0),w*Math.abs(b))
  }
 }
 function read(m){
  let felt=false
  for(let j=0;j<14;j++){
   const v=m.raw[j]
   if(v>0)felt=true
   m.signal[j]=Math.round(64*Math.max(.55*m.signal[j],v*(1-.65*m.adapt[j])))/64
   if(v<1e-12&&m.signal[j]<=1/64)m.signal[j]=0
   m.adapt[j]+=.18*(v-m.adapt[j])
   m.raw[j]=0
  }
  if(felt)m.events++
 }
 function surface(p,c){
  const {x,y,z}=c
  if(z<=3.01)press(c,0,0,-1,.28)
  if(z>=176.99)press(c,0,0,1,.28)
  if(z>=120)for(const [u,v,r] of H.tiles[H.index(x,y)].near)
   if((x-u)**2+(y-v)**2<=(r+7.06)**2)press(c,u-x,v-y,0,.32)
  const sys=p.ledges
  for(const w of sys.walls){
   if(Math.abs(x-w.x)>20.05||Math.abs(y-w.y)>113.05)continue
   for(const box of w.boxes){
    const gap=(t,j)=>Math.min(box[j+1]-t,Math.max(0,box[j]-t))
    const dx=gap(x,0),dy=gap(y,2),dz=gap(z,4)
    if(dx*dx+dy*dy+dz*dz<=7.05**2)press(c,dx,dy,dz,.32)
   }
  }
  if(sys.relief)for(const [u,v,w,a,b,h] of sys.relief.forms){
   if(Math.abs(x-u)>a+7.1||Math.abs(y-v)>b+7.1)continue
   if(((x-u)/(a+7))**2+((y-v)/(b+7))**2+((z-w)/(h+7))**2<1.001)
    press(c,(u-x)/(a+7)**2,(v-y)/(b+7)**2,(w-z)/(h+7)**2,.32)
  }
  if(c.nest?.load!=null){
   const q=Math.cos(c.pitch)
   press(c,q*Math.cos(c.a),q*Math.sin(c.a),Math.sin(c.pitch),p.nests.objects[c.nest.load].stone ? .65:.4)
  }
 }
 // A compliant 7-unit contact radius matches terrain clearance. Accumulate
 // equal, opposite impulses from the same snapshot before anyone swims.
 function prepare(p){
  const cells=p.cells,impulses=new Float64Array(3*cells.length)
  for(let i=0;i<cells.length;i++){
   const a=cells[i]
   surface(p,a)
   for(let j=i+1;j<cells.length;j++){
    const b=cells[j],x=wrap(b.x-a.x,lakeWidth)
    if(Math.abs(x)>=14)continue
    const y=wrap(b.y-a.y,720),z=b.z-a.z,d2=x*x+y*y+z*z
    if(d2>=196)continue
    const d=Math.sqrt(d2),nx=d?x/d:(a.id<b.id?1:-1),ny=d?y/d:0,nz=d?z/d:0
    const closing=(a.body.vx-b.body.vx)*nx+(a.body.vy-b.body.vy)*ny+(a.vz-b.vz)*nz
    const force=Math.min(.85,Math.max(0,.12*(14-d)+.36*closing))
    const load=Math.min(1,.14+force)
    press(a,nx,ny,nz,load);press(b,-nx,-ny,-nz,load)
    impulses[3*i]-=force*nx;impulses[3*i+1]-=force*ny;impulses[3*i+2]-=force*nz
    impulses[3*j]+=force*nx;impulses[3*j+1]+=force*ny;impulses[3*j+2]+=force*nz
   }
  }
  for(const [i,c] of cells.entries()){
   const ballast=c.nest?.load==null?0:p.nests.objects[c.nest.load].stone ? .07:.035
   const mass=.82+.18*Math.min(1,c.age/180)+2*ballast
   c.body.vx+=impulses[3*i]/mass;c.body.vy+=impulses[3*i+1]/mass;c.vz+=impulses[3*i+2]/mass
   read(c.hydro.touch)
  }
 }
 function project(m,nerves){
  for(let j=0;j<42;j++)nerves[j%24]+=m.weights[j]*m.signal[j%14]
 }
 return {names,hatch,press,read,prepare,project}
})()
if(typeof module!=='undefined')module.exports=Touch
