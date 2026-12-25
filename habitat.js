'use strict'

// A shared physical map makes experiments with different seeds comparable.
const Habitat=(()=>{
 const ledges=typeof module==='undefined'?(typeof Ledges==='undefined'?null:Ledges):require('./ledges')
 const width=typeof module==='undefined'?TankWidth:require('./tank-width'),height=720,size=16,cols=width/size,rows=height/size,N=cols*rows
 const caves=[{x:236,y:216,a:.32},{x:746,y:510,a:3.6}]
 const rocks=[[490,305,49],[523,355,31],[553,375,19],[421,582,39],
  [387,554,19],[801,139,43],[843,174,25],[111,522,32],[589,101,25]]
 for(const cave of caves){
  for(let i=0;i<9;i++){
   const a=cave.a+.87+i*(2*Math.PI-1.74)/8
   rocks.push([cave.x+82*Math.cos(a),cave.y+82*Math.sin(a),29+4*Math.sin(i*11)])
  }
 }
 const patches=[[225,220],[686,219],[730,513],[263,534]]
 const seasons=['Spring','Summer','Autumn','Winter']
 function climate(p){
  const phase=(p.t%4000)/1000
  const i=Math.floor(phase)
  return {name:seasons[i],factor:p.seasons?1+.45*Math.sin(phase*Math.PI/2):1,
   patch:i,next:10-Math.floor((p.t%1000)/100)}
 }
 const index=(x,y)=>Math.floor(y/size)*cols+Math.floor(x/size)
 const square=x=>x*x
 const distance=(x,y,r)=>square(x-r[0])+square(y-r[1])
 // Sight and whiskers can cross the seam even though all rocks lie inland.
 const sightRocks=[]
 for(const [x,y,r] of rocks){
  for(const dx of [-width,0,width])for(const dy of [-height,0,height]){
   const margin=r+174
   if(x+dx>=-margin&&x+dx<=width+margin&&y+dy>=-margin&&y+dy<=height+margin){
    sightRocks.push([x+dx,y+dy,r])
   }
  }
 }
 const tiles=Array.from({length:N},(_,i)=>{
  const x=(i%cols+.5)*size,y=(Math.floor(i/cols)+.5)*size
  const sheltered=caves.some(c=>square(x-c.x)+square(y-c.y)<80**2)
  const gain=sheltered ? .12 : 1
  return {
   solid:rocks.some(r=>distance(x,y,r)<r[2]**2),
   near:rocks.filter(r=>distance(x,y,r)<square(r[2]+25)),
   visible:sightRocks.filter(r=>distance(x,y,r)<square(r[2]+174)),
   u:gain*(.38*Math.sin(y*.014)+.16*Math.cos(y*.031)),
   v:gain*.26*Math.sin(x*.013)
  }
 })
 function clear(o,pad){
  if(o.z<120)return true
  for(const r of tiles[index(o.x,o.y)].near)if(distance(o.x,o.y,r)<square(r[2]+pad))return false
  return true
 }
 // Project onto the rock surface. At a tight seam, fall back to the last valid position.
 function resolve(o,pad,oldX,oldY){
  for(const r of tiles[index(o.x,o.y)].near){
   const d=distance(o.x,o.y,r)
   if(d>=square(r[2]+pad))continue
   const scale=(r[2]+pad+.01)/Math.sqrt(d||1)
   o.x=r[0]+(o.x-r[0])*scale
   o.y=r[1]+(o.y-r[1])*scale
  }
  if(!clear(o,pad)){o.x=oldX;o.y=oldY}
 }
 function relocate(o,pad){
  if(clear(o,pad))return
  const x=o.x,y=o.y
  for(let n=1;;n++){
   const r=4*Math.sqrt(n),a=2.4*n
   o.x=(x+r*Math.cos(a)+width)%width
   o.y=(y+r*Math.sin(a)+height)%height
   if(clear(o,pad))return
  }
 }
 // Broad surface flow and weaker return at depth. Both basins share
 // the same physical direction, with a smaller transverse oscillation.
 function stream(p,z){
  if(!p.anticipation||!p.currents)return {x:0,y:0}
  const m=p.basin,profile=1-z/145
  return {x:.42*profile*(m.id==null&&m.i?-m.flow:m.flow),y:.10*profile*m.swell}
 }
 // Depth-dependent part of the local velocity, shared by advection and
 // the paired sensors. A uniform background cancels in their difference.
 function water(p,o,z){
  const v=stream(p,z),m=p.basin
  if(!p.currents||!m||m.id!=null)return v
  if(m.branch)pullAt(v,m.branch,o,z)
  pullAt(v,m,o,z)
  return v
 }
 function pullAt(v,m,o,z){
  if(!m.flow)return
  const dx=m.x-o.x,dy=m.y-o.y,r=Math.hypot(dx,dy,(m.z-z)*1.55)
  if(r<148){
   const pull=m.flow*1.6*(1-r/148)/Math.max(22,r)
   v.x+=pull*dx;v.y+=pull*dy
  }
 }
 // Transport may sample tens of thousands of faces in one tick.
 const fluidModel=typeof module==='undefined'?null:require('./liquid')
 function fluid(p,o,z=o.z){
  return (fluidModel||Liquid).sample(p,o,z)
 }
 function drift(p,o,pad,dx=0,dy=0,advect=true){
  if(advect&&p.liquid){
   const flow=fluid(p,o)
   dx+=flow.x;dy+=flow.y;advect=false
  }
  const {x,y}=o, tile=tiles[index(x,y)]
  if(advect&&p.regions&&p.currents&&x>=width/3&&x<2*width/3&&y>=360)dx+=.64*Math.sin(p.t*Math.PI/160)
  if(advect&&p.basin&&p.currents){
   const v=water(p,o,o.z)
   dx+=v.x;dy+=v.y
  }
  o.x=(x+dx+(advect&&p.currents?tile.u:0)+width)%width
  o.y=(y+dy+(advect&&p.currents?tile.v:0)+height)%height
  if(!(o.z<120))resolve(o,pad,x,y)
 }
 function blocked(c,dx,dy,d,dz=0,sys,includeEnd=false){
  if(sys&&ledges.blocked(sys,c,dx,dy,dz))return true
  if(!d&&!includeEnd)return false
  for(const [x,y,r] of tiles[index(c.x,c.y)].visible){
   const u=x-c.x,v=y-c.y
   const along=d?(dx*u+dy*v)/d:1
   const t=includeEnd?Math.min(1,along):along
   if(t>0&&(includeEnd||t<1)&&!(c.z+dz*t<120)&&square(u-t*dx)+square(v-t*dy)<r*r)return true
  }
  return false
 }
 // Three whiskers measure distance to the first wall along each ray.
 function whiskers(c,inputs,contacts){
  if(c.z<120)return
  const reach=40+60*c.g[1]
  const obstacles=tiles[index(c.x,c.y)].visible
  for(let j=0;j<3;j++){
   const angle=c.a+(j-1)*.75,u=Math.cos(angle),v=Math.sin(angle)
   let hit=reach
   for(const [x,y,r] of obstacles){
    const dx=x-c.x,dy=y-c.y,along=dx*u+dy*v
    if(along<=0||along>hit+r)continue
    const disc=r*r-square(dx*v-dy*u)
    if(disc>=0)hit=Math.min(hit,along-Math.sqrt(disc))
   }
   inputs[6+j]=1-hit/reach
   if(contacts)contacts.push({x:hit*u,y:hit*v,wall:true,hit:hit<reach})
  }
 }

 // Three independent concentration fields. No meanings or behavioral rules
 // are attached to the channels. Rock boundaries reflect diffusing chemicals.
 const neighbors=tiles.map((tile,i)=>{
  const left=i%cols===0?i+cols-1:i-1,right=i%cols===cols-1?i-cols+1:i+1
  return [left,right,(i+N-cols)%N,(i+cols)%N].map(j=>tiles[j].solid?i:j)
 })
 const scratch=new Float64Array(N*3)
 function mix(p){
  const field=p.field
  for(let i=0;i<N;i++){
   const tile=tiles[i]
   if(tile.solid)continue
   const [l,r,t,b]=neighbors[i]
   const u=p.currents?tile.u*4/size:0,v=p.currents?tile.v*4/size:0
   for(let k=0;k<N*3;k+=N){
    const value=field[k+i]
    const spread=(field[k+l]+field[k+r]+field[k+t]+field[k+b]-4*value)*.14
    const carry=Math.abs(u)*(field[k+(u>0?l:r)]-value)+Math.abs(v)*(field[k+(v>0?t:b)]-value)
    const next=(value+spread+carry)*.93
    scratch[k+i]=next<.00001?0:next
   }
  }
  for(let i=0;i<field.length;i++)field[i]=scratch[i]
 }
 function waterIndex(c){
  const i=index(c.x,c.y)
  if(!tiles[i].solid)return i
  return neighbors[i].find(j=>!tiles[j].solid)??-1
 }
 function sense(p,c,inputs){
  if(!p.signals)return
  const i=waterIndex(c)
  if(i>=0)for(let k=0;k<3;k++)inputs[9+k]=p.field[i+N*k]
 }
 function emit(p,c,output,amount=.23){
  const i=waterIndex(c)
  if(i<0)return
  for(let k=0;k<3;k++){
   const j=i+N*k
   p.field[j]=Math.min(1,p.field[j]+amount*output[k])
  }
 }
 function initialize(p){
  if(p.field)return
  Object.assign(p,{field:Array(N*3).fill(0),currents:true,signals:true,seasons:true,memory:true})
  for(const c of p.cells)relocate(c,7)
  for(const f of p.food)relocate(f,3)
 }
 return {ledges,rocks,patches,caves,tiles,size,rows,cols,N,index,climate,clear,relocate,stream,water,fluid,drift,blocked,whiskers,mix,sense,emit,initialize}
})()
if(typeof module!=='undefined')module.exports=Habitat
