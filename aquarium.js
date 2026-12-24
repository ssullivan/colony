'use strict'

// Orthographic camera. Depth in metres is exaggerated 3x for display.
// The CPU uses the same basis for hit tests and back-projection as the GPU.
function cameraPose(w,h,yaw,pitch,zoom,focus){
 const u=Math.cos(yaw),v=Math.sin(yaw),s=Math.sin(pitch),c=Math.cos(pitch)
 const width=960*Math.abs(u)+720*Math.abs(v)
 const height=540*c+(720*Math.abs(u)+960*Math.abs(v))*s
 const sx=w*.9/width*zoom,sy=h*.745/height*zoom
 const origin=focus?[focus.x,focus.y,focus.z*3]:[480,360,270]
 const right=[u,v,0],down=[-v*s,u*s,c],near=[-v*c,u*c,-s]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 function project(o){
  const d=[o.x-origin[0],o.y-origin[1],o.z*3-origin[2]]
  return {x:w/2+sx*dot(d,right),y:h*.493+sy*dot(d,down),d:dot(d,near)}
 }
 function unproject(x,y){
  const a=(x-w/2)/sx,b=(y-h*.493)/sy
  const pt=origin.map((o,i)=>o+a*right[i]+b*down[i])
  return {x:Math.min(959,Math.max(0,pt[0])),y:Math.min(719,Math.max(0,pt[1])),z:Math.min(177,Math.max(3,pt[2]/3))}
 }
 return {origin,right,down,near,sx,sy,project,unproject}
}

// Rooted 3D fronds. The same centre lines drive both renderers.
function fronds(pool,visit){
 if(!pool.forest)return
 const phase=pool.t*.029
 for(const bed of pool.forest.beds){
  const h=180-Kelp.crown(bed)
  for(let j=0;j<11;j++){
   const a=j*2.4+bed.x,r=bed.radius*.79*Math.sqrt(j/11)
   const x=bed.x+r*Math.cos(a),y=bed.y+r*Math.sin(a)
   const height=h*(1-.43*j/11)
   const curve=t=>{
    const sway=7*Math.sin(phase+x*.012+t*3)+4*Math.sin(phase*.61+y*.02+t*6)
    const fan=bed.kind===1?24:9
    return [x+t*(sway+fan*Math.cos(a)),y+t*(fan*Math.sin(a)+5*Math.cos(phase+t*5)),540-t*height*3]
   }
   visit(bed,curve,a,j)
  }
 }
}

function makeAquarium(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'})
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
 uniform float time,sun,tilt;
 float wave(vec2 p){
   return sin(p.x*13.+sin(p.y*17.+time)*2.+time)+sin(p.x*32.-p.y*19.+time*.6)+.7*sin(p.x*55.+p.y*41.-time);
 }
 void main(){
  float x=uv.x,y=1.-uv.y;
  float d=mix(y,.51,tilt);
  float r=x+.33*y;
  float glint=wave(vec2(x*1.8,1./(.045+abs(y-.053))*.064));
  float top=exp(-abs(y-.058)*18.)*(1.-tilt);
  float ray=pow(.5+.5*sin(r*34.+sin(r*12.+time*.3)*2.5+time*.12),3.);
  ray+=.4*pow(.5+.5*sin(87.*r-time*.15),5.)+.26*pow(.5+.5*sin(174.*r+time*.2),4.);
  float window=exp(-pow(abs(r-.63)*2.6,2.));
  vec3 col=mix(vec3(.012,.04,.091),vec3(.018,.36,.396),pow(max(0.,1.-d),1.85));
  col+=vec3(.10,.33,.29)*window*exp(-d*2.)*(.72+ray*.67);
  col+=vec3(.25,.41,.32)*top*(.65+.23*glint+.4*window);
  col+=vec3(.33,.42,.29)*top*pow(max(0.,glint*.36),4.);
  col*=.5+.5*sun;
  for(int i=0;i<3;i++){
   float j=float(i);
   float floorY=.72+j*.081+.048*wave(vec2(x*.95+j*.44,1.7*j))+.007*wave(vec2(x*5.,2.*j));
   col=mix(col,vec3(.012,.12-j*.04,.16-j*.044),smoothstep(floorY-.03,floorY+.02,y)*.74*(1.-tilt));
  }
  col*=1.-.85*dot(uv-.5,uv-.5);
  gl_FragColor=vec4(col,1.);
 }`)
 const geo=program(`
 precision highp float;
 attribute vec3 pos,rgb;
 attribute float radius;
 uniform vec3 origin,right,down,nearby;
 uniform float time,scale,light,kind;
 varying vec3 tint;
 void main(){
   vec3 p=pos-origin;
   if(kind>2.5){p.x+=4.*sin(pos.y+time);p.z+=6.*sin(pos.x+time*.4);}
   float z=dot(p,nearby);
   gl_Position=vec4(dot(p,right),.014-dot(p,down),-z/1550.,1.);
   gl_PointSize=max(1.,radius*scale);
   float fog=clamp(.21-z*.0006,0.,.55);
   tint=(kind<1.5?mix(rgb,vec3(.03,.19,.23),fog):rgb*(1.-fog))*(.78+.22*light);
 }`,`
 precision highp float;
 uniform float kind;
 varying vec3 tint;
 void main(){
   if(kind<.5){gl_FragColor=vec4(tint,1.);return;}
   vec2 delta=(gl_PointCoord-.5)*2.;
   float r=dot(delta,delta);
   if(r>1.)discard;
   if(kind<1.5){gl_FragColor=vec4(tint,1.-smoothstep(.66,1.,r));return;}
   float a=exp(-5.*r);
   if(kind>2.5)a*=.53;
   gl_FragColor=vec4(tint,a);
 }`)
 function upload(data){
  const buffer=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  return buffer
 }
 const quad=upload([-1,-1,3,-1,-1,3])
 const uni=(obj,key)=>gl.getUniformLocation(obj,key)
 const loc=(obj,key)=>gl.getAttribLocation(obj,key)
 function attribute(obj,key,n,stride,offset){
  const i=loc(obj,key)
  gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset)
 }
 const rng={state:74615},rnd=()=>random(rng)
 const pts=[],glows=[],dust=[],fixed=[],flora=[],moving=[]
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
  const x=rnd()*960,y=rnd()*720
  stone(x,y,568,8+34*rnd(),34+36*rnd(),7)
  if(i%3===0){
   const col=rnd()<.5?[.075,.42,.39]:[.1,.31,.37]
   for(let j=0;j<6;j++){
    let root=[x+rnd()*25,y,547]
    const h=45+75*rnd()
    for(let k=0;k<7;k++){
     const tip=[root[0]+3*Math.sin(k*.65+i)+j-2.5,root[1]+Math.cos(j)*5,root[2]-h/7]
     stalk(fixed,root,tip,3.3-k*.35,mul(col,.48+k*.08))
     root=tip
    }
   }
  }
 }
 for(let i=0;i<3000;i++){
  const a=.32+.72*rnd()
  vertex(dust,[rnd()*1250-140,rnd()*990-120,rnd()*690-75],[.47*a,.96*a,.88*a],1+rnd()*4)
 }
 const scene=upload(fixed),specks=upload(dust),tips=upload(flora),dynamic=gl.createBuffer()
 const palette=[[.5,1,.8],[.56,.88,1],[1,.76,.42],[1,.54,.63],[.84,.76,1],[.69,1,.48]]
 function fish(c,p,chosen,pose){
  const hunter=p.predation&&c.hunter,g=p.predation&&c.arms
  const style=hunter?g.style:-1
  const color=hunter?[[1,.32,.19],[1,.54,.18],[1,.26,.48]][style]:
   mul(palette[c.family%palette.length],g?1-.3*g.pattern:1)
  const phase=c.stroke??(.31*p.t+c.id*3),wave=Math.sin(phase),power=c.effort??.55
  const detail=chosen||pose.sx>2.2
  const finLift=(.6+power*3.4)*Math.cos(phase)
  // A caudal wave builds in amplitude towards the tail. All attached
  // fins share the same travelling backbone, including in orbit view.
  const bend=x=>x<0?Math.sin(phase+x*.12)*(.9+5.6*power)*(x/23)**2:0
  const a=c.a,co=Math.cos(a),si=Math.sin(a)
  const pitch=Math.atan2(c.vz*1.6,1.6),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const size=(c.age<180 ? .81:1.03)*(1+.24*c.g[0])*(hunter?1.65+.35*g.power:1)
  const scale=Math.max(.87,Math.sqrt(pose.sx*pose.sy))
  // Keep small animals in proportion on narrow displays, while the water
  // column fits the viewport. Only local vertex offsets are corrected.
  const kx=scale/pose.sx-1,ky=scale/pose.sy-1
  const R=pose.right,B=pose.down
  function pt(f,l,h){
   l+=bend(f)
   const k=f*cp-h*sp
   const x=k*co-l*si,y=k*si+l*co,z=h*cp+f*sp
   const a=kx*(x*R[0]+y*R[1]),b=ky*(x*B[0]+y*B[1]+z*B[2])
   return [c.x+size*(x+a*R[0]+b*B[0]),c.y+size*(y+a*R[1]+b*B[1]),c.z*3+size*(z+b*B[2])]
  }
  const center=pt(0,0,0)
  vertex(glows,center,mul(color,chosen ? .86:.34),chosen?98:57)
  if(hunter){
   // A swept dorsal sail, a jagged reef crest or a flexible photophore.
   if(style===0){
    tri(moving,pt(4,0,-5),pt(-7,0,-16),pt(-6,0,-4),color,.85)
    tri(moving,pt(4,0,-5),pt(-7,0,-16),pt(-4,0,-9),[1,.7,.42])
   }else if(style===1){
    for(let j=-7;j<6;j+=3)tri(moving,pt(j+3,0,-3),pt(j-3,0,-10-wave),pt(j-1,0,-3),color,1.2)
   }else{
    const bulb=pt(16+wave,0,-10+2*wave),light=[.4,1,.97]
    const stem=pt(5,0,-14),bend=pt(14,0,-16+wave)
    stalk(moving,pt(3,0,-5),stem,.72,color)
    stalk(moving,stem,bend,.72,color)
    stalk(moving,bend,bulb,.72,color)
    if(arms.lit(c)){
     vertex(pts,bulb,light,8+wave)
     vertex(glows,bulb,light,65+15*wave)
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
  let prev
  const sections=detail?[[11.5,0],[10,2.4],[8,4.2],[5,5.9],[2,6.6],[-1,6.4],[-5,5.1],[-10,2.5],[-14,1.3],[-16,.85]]:
   [[11,0],[8,4],[3,6.6],[-4,5.5],[-10,2.4],[-15,1.1]]
  const segments=detail?16:8
  for(const [x,r] of sections){
   const ring=[]
   for(let j=0;j<segments;j++){
    const angle=j*TAU/segments
    ring.push(pt(x,Math.cos(angle)*r*.91,.95*r*Math.sin(angle)))
   }
   if(prev)for(let j=0;j<segments;j++){
    const k=(j+1)%segments,v=Math.sin((j+.5)*TAU/segments)
    const stripe=Math.abs(v)<.21&&x<4
    const shade=stripe?1.22:.87-.32*v
    const col=detail&&v>.45?color.map(n=>.36+.64*n):color
    tri(moving,prev[j],prev[k],ring[j],col,shade)
    tri(moving,prev[k],ring[k],ring[j],col,shade*.96)
   }
   prev=ring
  }
  for(const sign of [-1,1]){
   const eye=pt(7,sign*4.6,-1.45)
   if(detail)vertex(pts,eye,[1,.86,.43],3.8)
   vertex(pts,pt(7,sign*4.84,-1.45),[.008,.03,.056],detail?2.8:3.7)
   if(detail)vertex(pts,pt(7.52,sign*5.1,-1.94),[.88,1,.99],.95)
   const root=pt(3,sign*5.45,1.4),tip=pt(-9,(10+c.g[2]*5)*sign,finLift+1)
   const edge=pt(-8,sign*8,3+finLift*.55)
   tri(moving,root,tip,edge,color,.77)
   tri(moving,root,edge,pt(-4,sign*4,2),color,.57)
   if(c.body){
    const pump=(.5+.5*Math.sin(c.body.phase))*(.24+.84*c.body.breath)
    const edge=pt(2.6,sign*(6.01+pump),.1)
    const red=c.body.distress
    const tint=[.24+.72*red,.64*(1-red),.58*(1-red)]
    tri(moving,pt(4.8,sign*5.48,-2.45),edge,pt(4.5,sign*5.43,2.9),tint,.72+pump*.5)
    if(red>.08)vertex(glows,edge,[red*.66,.05,.03],12+pump*6)
   }
   if(detail){
    const accent=mul(color,1.28)
    stalk(moving,root,tip,.23,accent)
    for(let i=0;i<4;i++){
     const x=-3-i*2.3
     vertex(pts,pt(x,sign*(5.45-i*.88),-.9),accent,1.35-i*.14)
    }
    const gill=pt(3.7,sign*(5.98+.19*(c.body?Math.sin(c.body.phase):wave)),.18)
    tri(moving,pt(4,sign*5,-3),gill,pt(4.7,sign*5,2.8),color,.45)
   }
   if(hunter){
    const jaw=pt(13,sign*2,4+wave)
    tri(moving,pt(2,sign*5,3),jaw,pt(7,0,6),color,1.16)
    tri(moving,pt(7,sign*3,1),pt(10,sign*2,1),pt(9,sign*3,4),[1,.96,.78])
    for(let j=0;j<3;j++){
     const x=3-j*2.5,l=sign*(6.9-j*.34)
     tri(moving,pt(x,l,-3),pt(x-1.5,l,-2),pt(x-2,l,3),color,.43)
    }
   }else{
    const feeler=pt(12+8*c.g[1],sign*6,-5)
    stalk(moving,pt(6,sign*2,-2),feeler,.59,color)
    vertex(pts,feeler,color,1.85)
   }
   const end=pt(-24,0,sign*(5+c.g[0]*3)),notch=pt(-19,0,0)
   const ridge=pt(-19,0,sign*3.4),base=pt(-14,0,sign)
   tri(moving,base,ridge,end,color,1.1)
   tri(moving,base,end,notch,color,.78)
   tri(moving,base,notch,pt(-14,0,0),color,.59)
   if(detail)stalk(moving,base,end,.23,mul(color,1.24))
  }
  vertex(pts,pt(0,0,-6),[1,1,.89],3)
  if(c.due)vertex(glows,pt(-3,0,1),[1,.52,.12],38)
 }
 function batch(buffer,n,type){
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  attribute(geo,'pos',3,28,0);attribute(geo,'rgb',3,28,12);attribute(geo,'radius',1,28,24)
  gl.uniform1f(uni(geo,'kind'),type)
  gl.drawArrays(type?gl.POINTS:gl.TRIANGLES,0,n/7)
 }
 function draw(data,type){
  if(!data.length)return
  gl.bindBuffer(gl.ARRAY_BUFFER,dynamic)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW)
  batch(dynamic,data.length,type)
 }
 function paint(pool,pose,ratio,selected){
  gl.viewport(0,0,canvas.width,canvas.height)
  const time=pool.t*.018,sun=pool.weather.light
  gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST)
  gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.useProgram(sky)
  gl.bindBuffer(gl.ARRAY_BUFFER,quad)
  attribute(sky,'position',2,0,0)
  gl.uniform1f(uni(sky,'time'),time);gl.uniform1f(uni(sky,'sun'),sun)
  gl.uniform1f(uni(sky,'tilt'),-pose.near[2])
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.useProgram(geo)
  const {right,down,near,origin,sx,sy}=pose
  const scale=ratio*Math.max(.75,Math.sqrt(sx*sy))
  gl.uniform3fv(uni(geo,'right'),mul(right,2*ratio*sx/canvas.width))
  gl.uniform3fv(uni(geo,'down'),mul(down,2*ratio*sy/canvas.height))
  gl.uniform3fv(uni(geo,'nearby'),near)
  gl.uniform3fv(uni(geo,'origin'),origin)
  gl.uniform1f(uni(geo,'time'),time);gl.uniform1f(uni(geo,'scale'),scale)
  gl.uniform1f(uni(geo,'light'),sun)
  gl.enable(gl.DEPTH_TEST)
  batch(scene,fixed.length,0)
  moving.length=pts.length=glows.length=0
  fronds(pool,(bed,curve,angle,j)=>{
   const color=Kelp.colors[bed.kind]
   let root=curve(0)
   for(let k=1;k<=10;k++){
    const t=k/10,tip=curve(t),a=angle+k*2.52+time*.15
    const shade=.23+.53*t
    stalk(moving,root,tip,1.75-t,mul(color,shade*.74))
    const breadth=bed.kind===1?6:bed.kind===0?3:2
    const span=(bed.kind===1?15:9)*(1-.45*t)
    const end=[tip[0]+span*Math.cos(a),tip[1]+span*Math.sin(a),tip[2]-5]
    const ridge=[tip[0]-breadth*Math.sin(a),tip[1]+breadth*Math.cos(a),tip[2]+5]
    tri(moving,root,ridge,end,color,shade)
    tri(moving,root,tip,end,color,shade*.63)
    if(bed.kind===2&&k>6)vertex(pts,end,mul(color,1.18),3.8)
    root=tip
   }
   if(j<3)vertex(glows,root,mul(color,.15),49)
  })
  for(const c of pool.cells)if(c!==selected)fish(c,pool,false,pose)
  if(pool.sea)for(let i=0;i<Sea.N;i++){
   const a=pool.sea.algae[i],w=pool.sea.debris[i]
   if(a+w<.035)continue
   const {x,y,z}=Sea.cells[i],q=i*2.39996
   const xyz=[x+21*Math.sin(q+time*.26),y+21*Math.cos(q*.7+time*.23),z*3+32*Math.sin(q*.3)]
   vertex(glows,xyz,[.034*a+.027*w,.082*a+.019*w,.019*a+.008*w],128)
   if(a>.12)vertex(glows,[xyz[0]+12,xyz[1],xyz[2]+6*Math.sin(time+q)],[a*.7,a,a*.42],4.2)
  }
  for(const f of pool.food){
   const col=f.mineral?[1,.46,.22]:[[.78,1,.54],[1,.76,.28],[1,.49,.78]][f.kind]
   const xyz=[f.x,f.y,f.z*3]
   vertex(pts,xyz,col,4.3);vertex(glows,xyz,mul(col,.48),22)
  }
  for(const [x,y] of column.vents){
   vertex(glows,[x,y,492],[1,.32,.09],112)
   for(let j=0;j<19;j++){
    const q=(pool.t+j*13)%110
    vertex(glows,[x+10*Math.sin(q*.15+j),y+j,527-q],[.85,.26,.095],12)
   }
  }
  if(pool.overlay!=='off'){
   for(let k=0;k<3;k++){
    if(pool.overlay!=null&&pool.overlay!=='all'&&+pool.overlay!==k)continue
    const color=[[.1,.69,1],[1,.22,.56],[1,.55,.11]][k]
    for(let i=0;i<column.N;i++){
     const f=pool.field[i+k*column.N]
     if(f<.018)continue
     const site=column.sites[i]
     const jitter=(i*5249%83)-41
     vertex(glows,[site.x+jitter*.27,site.y,site.z*3+jitter*.59],mul(color,f*.15),95)
    }
   }
  }
  draw(moving,0)
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
  draw(pts,1);batch(tips,flora.length,1)
  gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE)
  batch(specks,dust.length,3)
  draw(glows,2)
  gl.depthMask(true)
  // Keep a tracked animal visible when a foreground reef crosses the camera.
  if(selected){
   gl.clear(gl.DEPTH_BUFFER_BIT)
   moving.length=pts.length=glows.length=0
   fish(selected,pool,true,pose)
   gl.disable(gl.BLEND);draw(moving,0)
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
  bg.addColorStop(0,'#39918e');bg.addColorStop(.44,'#0b4253');bg.addColorStop(1,'#031322')
  g.fillStyle=bg;g.fillRect(0,0,w,h)
  const dot=(o,size,col)=>{
   const {x,y}=pose.project(o)
   g.fillStyle=col;g.beginPath();g.arc(x,y,size,0,TAU);g.fill()
  }
  for(const [x,y,r] of world.rocks){
   const a=pose.project({x,y,z:135}),b=pose.project({x,y,z:180})
   g.lineWidth=r*pose.sx*1.85;g.lineCap='round';g.strokeStyle='#102d39'
   g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke()
  }
  if(pool.sea)for(let i=0;i<Sea.N;i++){
   const a=pool.sea.algae[i]
   if(a<.05)continue
   const {x,y}=pose.project(Sea.cells[i])
   const r=65*Math.max(.7,pose.sx)
   const haze=g.createRadialGradient(x,y,0,x,y,r)
   haze.addColorStop(0,'rgba(163,221,89,'+a*.085+')');haze.addColorStop(1,'rgba(163,221,89,0)')
   g.fillStyle=haze;g.fillRect(x-r,y-r,2*r,2*r)
  }
  fronds(pool,(bed,curve,angle)=>{
   const project=([x,y,z])=>pose.project({x,y,z:z/3})
   const color=['#90c151','#d89b49','#57cec1'][bed.kind]
   g.save();g.lineWidth=1.6;g.strokeStyle=color;g.globalAlpha=.5
   let root=project(curve(0))
   for(let k=1;k<=10;k++){
    const tip=project(curve(k/10)),side=Math.cos(angle+k*2.52)
    g.beginPath();g.moveTo(root.x,root.y);g.lineTo(tip.x,tip.y)
    g.lineTo(tip.x+side*pose.sx*(bed.kind===1?15:9),tip.y-4);g.stroke()
    if(k>6&&bed.kind===2)dot({x:curve(k/10)[0],y:curve(k/10)[1],z:curve(k/10)[2]/3},2,color)
    root=tip
   }
   g.restore()
  })
  for(const f of pool.food)dot(f,2.4,['#d9ff8e','#ffbc5f','#ff9ed2'][f.kind])
  for(const c of pool.cells){
   const {x,y}=pose.project(c),tip=pose.project({x:c.x+Math.cos(c.a),y:c.y+Math.sin(c.a),z:c.z+c.vz*.2})
   const hunter=pool.predation&&c.hunter
   const color=hunter?['#ff8064','#ffaf54','#ff608b'][c.arms.style]:'hsl('+((c.family*51)%360)+' 88% 75%)'
   g.save();g.translate(x,y);g.rotate(Math.atan2(tip.y-y,tip.x-x))
   g.scale(Math.max(.7,pose.sx),Math.max(.7,pose.sx))
   g.fillStyle=color;g.shadowColor=color;g.shadowBlur=c===selected?24:8
   if(hunter){
    g.scale(1.75,1.75)
    if(c.arms.style===2){
     g.strokeStyle=color;g.lineWidth=1;g.beginPath();g.moveTo(2,0);g.quadraticCurveTo(4,-20,14,-9);g.stroke()
     if(arms.lit(c)){
      g.fillStyle='#8effff';g.beginPath();g.arc(14,-9,2.6,0,TAU);g.fill();g.fillStyle=color
     }
    }else{
     g.beginPath();g.moveTo(-6,0);g.lineTo(-6,-13);g.lineTo(5,0);g.fill()
    }
   }
   g.beginPath();g.ellipse(0,0,10,6,0,0,TAU);g.fill()
   const flap=Math.sin(c.stroke??pool.t*.3+c.id)*(1+4*(c.effort??.55))
   g.beginPath();g.moveTo(-6,0);g.lineTo(-20,-6+flap);g.lineTo(-16,flap);g.lineTo(-20,6+flap);g.fill()
   g.beginPath();g.moveTo(2,0);g.lineTo(-7,7+flap*.4);g.lineTo(-4,1);g.fillStyle='#ffffff65';g.fill()
   if(c.body){
    g.strokeStyle=c.body.distress>.12?'#ff815e':'#265958';g.lineWidth=.8+c.body.breath
    g.beginPath();g.moveTo(2,-3);g.quadraticCurveTo(-1+Math.sin(c.body.phase),0,2,3);g.stroke()
   }
   g.fillStyle='#0a3240';g.beginPath();g.arc(5,-2,1.8,0,TAU);g.fill()
   g.restore()
  }
 }
 return {paint,backend:'Canvas'}
}
