'use strict'

// Each species has a small mesh for the distant reef and a more detailed
// one for close observations. Geometry never encodes food value.
const Forage=(()=>{
 const palette=[[.67,1,.34],[1,.59,.12],[1,.46,.72]]
 const tau=2*Math.PI
 function build(kind,detail){
  const points=[],faces=[]
  const vertex=(x,y,z)=>points.push([x,y,z])-1
  const color=kind===4?[1,.47,.26]:kind===3?[.35,.84,.96]:palette[kind],light=color.map(x=>.6+.4*x)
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
  if(kind===3||kind===4){
   // Copepod. A single eye, segmented abdomen, paired swimming legs,
   // long antennules and two tail rami. Joint motion follows the kick.
   const joint=(a,b,r,tint)=>{
    const left=vertex(...a),right=vertex(...b)
    const mid=b.map((x,i)=>(a[i]+x)*.5)
    for(const [y,z] of [[0,r],[r,0]]){
     const top=vertex(mid[0],mid[1]-y,mid[2]-z)
     const bottom=vertex(mid[0],mid[1]+y,mid[2]+z)
     faces.push([left,top,right,tint,1],[left,right,bottom,tint,.89])
    }
   }
   if(kind===4){
    // Twin stalked eyes, arched abdomen, swimming fans and long feelers.
    spindle(1.6,0,0,3.7,1.67,ball,detail?9:5,color)
    for(let i=0;i<5;i++)spindle(-1.6-1.04*i,0,.115*i*i,1.12,1.36-.14*i,ball,detail?7:4,i%2?color:light)
    for(const s of [-1,1]){
     spindle(4.1,s*.96,-.83,.58,.59,ball,5,[.07,.2,.24])
     joint([4,0,-.3],[9.6,s*3.3,-1.8],.16,light)
     joint([-5.7,0,1.7],[-8.6,s*1.8,2.7],.84,color)
     for(let j=0;j<4;j++)joint([2-j,s*.55,.9],[-.5-j,s*1.35,3.2],.26,light)
    }
   }else{
   spindle(.4,0,0,3.1,1.48,[[-1,0],[-.8,.54,.76],[-.38,.9,.88],[.3,1,1.04],[.8,.73,1],[1,0,1.2]],detail?10:5,color)
   spindle(2.5,0,-.88,.57,.53,ball,detail?8:4,[.92,.28,.13])
   for(let i=0;i<3;i++)spindle(-2.24-.84*i,0,.12*i,.76,.84-.18*i,ball,detail?8:4,i%2?color:light)
   for(const sign of [-1,1]){
    joint([-4,0,.2],[-5.8,sign*1.15,.55],.32,color)
    joint([2.1,0,-.6],[4.8,sign*1.8,-2.6],.15,light)
    joint([4.8,sign*1.8,-2.6],[6.7,sign*4,-3.25],.09,light)
    for(let i=0;i<3;i++){
     const a=[1-i,sign*.8,.55],b=[.6-i,sign*1.8,1.86],tip=[-1.1-i,sign*2,2.6]
     joint(a,b,.24,color)
     joint(b,tip,.18,light)
    }
   }
   }
  }else if(kind===1){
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
 const forms=[false,true].map(detail=>[0,1,2,3,4].map(k=>build(k,detail)))
 function visit(k,detail,phase,x,y,z,face,pod){
  const {points,mesh}=forms[+detail][pod?.mysid?4:pod?3:k]
  const angle=pod?pod.heading:phase
  const u=Math.cos(angle),v=Math.sin(angle),a=pod?-.14+.08*Math.sin(phase):.45*Math.sin(phase*1.24)+.19
  const s=Math.sin(a),c=Math.cos(a)
  const size=pod ? .7+.3*Math.min(1,pod.energy/45) : 1
  const rotated=points.map(([i,j,h])=>{
   if(pod){
    if(h>1.6)i-=.66*(h-1.6)*Math.cos(phase)
    if(h< -2)h+=.25*Math.sin(phase)
    i*=size;j*=size;h*=size
   }
   const q=i*c-h*s
   return [x+q*u-j*v,y+q*v+j*u,z+i*s+h*c]
  })
  for(const [i,j,h,tint,shade,nx,ny,nz] of mesh){
   const lit=(nx*c-nz*s)*u-ny*v
   const strength=.92-.38*(nx*s+nz*c)-.22*lit
   face(rotated[i],rotated[j],rotated[h],tint,shade*strength)
  }
 }
 function paint(g,kind,x,y,scale,phase,detail=false,pod){
  const list=[]
  visit(kind,detail,phase,0,0,0,(a,b,c,color,s)=>list.push([a,b,c,color,s,a[1]+b[1]+c[1]]),pod)
  list.sort((a,b)=>a[5]-b[5])
  g.save();g.translate(x,y);g.scale(scale,scale)
  for(const [a,b,c,color,s] of list){
   g.fillStyle='rgb('+color.map(v=>Math.round(255*v*s)).join(',')+')'
   g.beginPath();g.moveTo(a[0],a[2]);g.lineTo(b[0],b[2]);g.lineTo(c[0],c[2]);g.closePath();g.fill()
   if(detail){g.lineWidth=.07;g.strokeStyle=g.fillStyle;g.stroke()}
  }
  g.restore()
 }
 const reaction=c=>c.lastReaction??(typeof module==='undefined'?Tasting:require('./tasting')).last(c)
 const phase=(p,f)=>f.pod?tau*((p.t+f.pod.phase)%23)/23:.016*p.t+f.expires*.79+f.x*.014
 // A short fan of water leaving the lips. Draw from the recorded
 // reaction age, independently of frame rate or simulation randomness.
 function jet(c,emit){
  const last=reaction(c)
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
  const last=reaction(c)
  const since=last?.spit?c.age-last.age:Infinity
  return Math.max(age<12?Math.sin(Math.PI*(age+1)/13):0,since<8?Math.sin(Math.PI*since/8):0)
 }
 // A tapered silver flank and a forked yellow tail. Tail motion builds
 // towards the caudal fin. Canvas and WebGL share the same triangles.
 function silver(c,t,face,depth=3,distant=false){
  const u=Math.cos(c.a),v=Math.sin(c.a),wave=.47*t+c.id
  const size=.68+.32*Math.min(1,c.age/180),pitch=.25*c.vz
  const point=(x,y,z)=>{
   y+=Math.sin(wave+x*.45)*Math.max(0,-x/8)**2*1.38
   return [c.x+size*(u*x-v*y),c.y+size*(v*x+u*y),3*c.z+size*(z+pitch*x)*3/depth]
  }
  const back=[.12,.43,.57],stripe=[.52,.87,.95],silver=[.88,.98,1],gold=[1,.75,.28]
  if(distant){
   const head=point(6,0,0),tail=point(-6,0,0)
   const rim=[point(1,0,-2),point(1,1.5,0),point(1,0,2),point(1,-1.5,0)]
   for(let i=0;i<4;i++){
    const a=rim[i],b=rim[(i+1)%4],tint=i===0||i===3?stripe:silver
    face(head,a,b,tint,1);face(tail,b,a,tint,.89)
   }
   face(tail,point(-9,0,2.5),point(-9,0,-2.5),gold,1)
   return
  }
  const bands=[back,stripe,silver,silver,stripe,back]
  let prior
  for(const [x,r] of [[-6,.38],[-2.5,1.55],[1.8,2.13],[4.8,1.42],[6,.18]]){
   const ring=bands.map((_,j)=>point(x,.68*r*Math.sin(j*tau/6),-r*Math.cos(j*tau/6)))
   if(prior)for(let j=0;j<6;j++){
    const k=(j+1)%6,tint=bands[j]
    face(prior[j],ring[j],ring[k],tint,1)
    face(prior[j],ring[k],prior[k],tint,.92)
   }
   prior=ring
  }
  face(point(-3,0,-1),point(0,0,-3.4),point(.8,0,-1.9),stripe,1)
  for(const side of [-1,1]){
   face(point(-5,0,0),point(-9,0,side*2.65),point(-7.4,0,0),gold,1)
   face(point(1,side,0),point(-2,side*2.6,1.4),point(.5,side,1),gold,.96)
   face(point(3.2,1.32*side,-.3),point(4.15,1.22*side,-.84),point(4.4,1.28*side,.2),[.02,.1,.15],1)
  }
 }
 function drawSilver(g,c,t,project,depth=3){
  const mesh=[]
  silver(c,t,(a,b,d,color,shade)=>{
   const points=[a,b,d].map(([x,y,z])=>project({x,y,z:z/3}))
   mesh.push({points,color,shade,depth:points.reduce((n,p)=>n+p.d,0)})
  },depth)
  mesh.sort((a,b)=>a.depth-b.depth)
  for(const {points:[a,b,d],color,shade} of mesh){
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(d.x,d.y);g.closePath()
   g.fillStyle='rgb('+color.map(v=>Math.round(255*v*shade)).join(',')+')'
   g.fill();g.lineWidth=.42;g.strokeStyle=g.fillStyle;g.stroke()
  }
 }
 return {visit,paint,phase,gape,jet,silver,drawSilver}
})()
if(typeof module!=='undefined')module.exports=Forage
