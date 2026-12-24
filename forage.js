'use strict'

// Each species has a small mesh for the distant reef and a more detailed
// one for close observations. Geometry never encodes food value.
const Forage=(()=>{
 const palette=[[.67,1,.34],[1,.59,.12],[1,.46,.72]]
 const tau=2*Math.PI
 function build(kind,detail){
  const points=[],faces=[]
  const vertex=(x,y,z)=>points.push([x,y,z])-1
  const color=palette[kind],light=color.map(x=>.6+.4*x)
  function spindle(cx,cy,cz,length,width,profile,n,tint){
   let previous
   for(const [x,r,shade] of profile){
    const ring=[]
    for(let j=0;j<n;j++){
     const a=tau*j/n
     ring.push(vertex(cx+x*length,cy+Math.cos(a)*width*r,cz+Math.sin(a)*width*r))
    }
    if(previous)for(let j=0;j<n;j++){
     const h=(j+1)%n
     faces.push([previous[j],previous[h],ring[j],tint,shade],
      [previous[h],ring[h],ring[j],tint,shade])
    }
    previous=ring
   }
  }
  const ball=detail?[[-1,0],[-.8,.6,1.08],[-.36,.93,1],[.24,.98,.94],[.78,.63,1],[1,0,1.15]]:
   [[-1,0],[0,1,1],[1,0,1.1]]
  if(kind===1){
   // A ribbed golden shell tapers towards two glassy tips.
   const bands=[[-1,0],[-.76,.52,1.18]]
   if(detail)for(let i=-7;i<=7;i++){
    const x=i*.095,r=1-.76*x*x
    bands.push([x,r,i%2?.73:1.2])
   }
   else bands.push([0,1,1])
   bands.push([.76,.52,1],[1,0,1.18])
   spindle(0,0,0,4.9,2.05,bands,detail?10:4,color)
   if(detail)for(const s of [-1,1])spindle(4.85*s,0,0,.76,.23,ball,5,light)
  }else{
   spindle(0,0,0,2.8,2.66,ball,detail?12:5,color)
   if(kind===0){
    for(let i=0;i<7;i++){
     const a=tau*i/7,dy=Math.cos(a),dz=Math.sin(a)
     const x=1.3*Math.sin(a*3)
     const l=vertex(-.52,dy*2,dz*2),r=vertex(.52,dy*2,dz*2)
     const base=vertex(0,dy*2-dz*.6,dz*2+dy*.6),tip=vertex(x,4.7*dy,4.7*dz)
     faces.push([l,r,tip,light,1],[l,tip,base,color,.8],[r,base,tip,color,1])
    }
   }else if(detail){
    for(let j=0;j<14;j++){
     const a=j*tau/14,x=1.2*Math.sin(2*a)
     const r=2.7-.23*x*x
     spindle(x,r*Math.cos(a),r*Math.sin(a),.47,.49,ball,5,light)
    }
   }
  }
  // Only one of the triangles joining a pole to a ring has area.
  const mesh=[]
  for(const [a,b,c,tint,shade] of faces){
   const u=points[b].map((q,i)=>q-points[a][i]),v=points[c].map((q,i)=>q-points[a][i])
   const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
   const length=Math.hypot(x,y,z)
   if(length>.0001)mesh.push([a,b,c,tint,shade,x/length,y/length,z/length])
  }
  return {points,mesh}
 }
 const forms=[false,true].map(detail=>palette.map((_,k)=>build(k,detail)))
 function visit(k,detail,phase,x,y,z,face){
  const {points,mesh}=forms[+detail][k]
  const u=Math.cos(phase),v=Math.sin(phase),a=.45*Math.sin(phase*1.24)+.19
  const s=Math.sin(a),c=Math.cos(a)
  const rotated=points.map(([i,j,h])=>{
   const q=i*c-h*s
   return [x+q*u-j*v,y+q*v+j*u,z+i*s+h*c]
  })
  for(const [i,j,h,tint,shade,nx,ny,nz] of mesh){
   const lit=(nx*c-nz*s)*u-ny*v
   const strength=.92-.38*(nx*s+nz*c)-.22*lit
   face(rotated[i],rotated[j],rotated[h],tint,shade*strength)
  }
 }
 function paint(g,kind,x,y,scale,phase,detail=false){
  const list=[]
  visit(kind,detail,phase,0,0,0,(a,b,c,color,s)=>list.push([a,b,c,color,s,a[1]+b[1]+c[1]]))
  list.sort((a,b)=>a[5]-b[5])
  g.save();g.translate(x,y);g.scale(scale,scale)
  for(const [a,b,c,color,s] of list){
   g.fillStyle='rgb('+color.map(v=>Math.round(255*v*s)).join(',')+')'
   g.beginPath();g.moveTo(a[0],a[2]);g.lineTo(b[0],b[2]);g.lineTo(c[0],c[2]);g.closePath();g.fill()
   if(detail){g.lineWidth=.07;g.strokeStyle=g.fillStyle;g.stroke()}
  }
  g.restore()
 }
 const phase=(p,f)=>.016*p.t+f.expires*.79+f.x*.014
 // A short fan of water leaving the lips. Draw from the recorded
 // reaction age, independently of frame rate or simulation randomness.
 function jet(c,emit){
  const last=c.mouth?.log[0]
  if(!last?.spit)return
  const age=c.age-last.age
  if(age<1||age>9)return
  const t=age/10
  for(let i=0;i<7;i++){
   const a=i*2.4,r=t*(1.3+i*.7)
   emit(12+(9+i*1.3)*t,r*Math.cos(a),1+r*Math.sin(a)-t*t*3,1.6*(1-t))
  }
 }
 const gape=c=>{
  const age=c.gut?.packets.at(-1)?.age
  const last=c.mouth?.log[0]
  const since=last?.spit?c.age-last.age:Infinity
  return Math.max(age<12?Math.sin(Math.PI*(age+1)/13):0,since<8?Math.sin(Math.PI*since/8):0)
 }
 return {visit,paint,phase,gape,jet}
})()
if(typeof module!=='undefined')module.exports=Forage
