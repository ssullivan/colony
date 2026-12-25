'use strict'

// The light camera and the viewer use the same positions in metres.
// World depth increases downwards. The camera's optional 3× exaggeration
// only changes the view, never the direction of sunlight.
const Sunlight=(()=>{
 const space=`
 const vec2 slope=vec2(.46,-.21);
 const vec2 extent=vec2(${W+240}.,960.);
 vec2 chart(vec2 p){return clamp((p+120.)/extent,0.,1.);}
 `
 const field=space+`
 uniform sampler2D relief,swells;
 uniform vec4 effects;
 // Light-space depth is in red. The overhead camera supplies ambient
 // occlusion in green. A single atlas serves every camera orientation.
 float shadeAt(vec2 foot,float z){
  float first=texture2D(relief,chart(foot)).r*210.;
  return smoothstep(2.8,12.,z-first)*effects.x;
 }
 vec2 drift(float t){return vec2(.018,-.013)*t;}
 `
 const shafts=field+`
 // Integrate scattered sunlight over a short stretch of the viewing ray.
 // Each sample projects back to the surface and checks the reef shadow.
 uniform vec3 toward;
 uniform float samples;
 float scatter(vec3 centreRay,float t){
  float glow=0.;
  for(int i=0;i<5;i++){
   if(float(i)>=samples)break;
   vec3 q=centreRay+toward*(126.*((float(i)+.5)/samples-.5));
   vec2 foot=q.xy-slope*q.z;
   float beam=texture2D(swells,foot/415.+drift(t)).b;
   float wet=smoothstep(-4.,14.,q.z)*(1.-smoothstep(18.,196.,q.z));
   glow+=wet*(1.-shadeAt(foot,q.z))*beam;
  }
  return glow/samples;
 }`
 const lighting=field+`
 vec3 illuminate(vec3 base,vec3 p,float t,float sun,float haze,float skin){
  vec2 foot=p.xy-slope*p.z;
  float shadow=shadeAt(foot,p.z);
  vec2 roof=texture2D(relief,chart(p.xy)).gb;
  // The horizon estimate belongs to the first overhead surface.
  // Under overhangs fade it to a diffuse shelter term.
  float enclosed=mix(roof.x,.55,smoothstep(5.,32.,p.z-roof.y*210.));
  float occ=effects.w*enclosed;
  vec2 uv=foot/238.;
  vec4 a=texture2D(swells,uv+drift(t));
  vec4 b=texture2D(swells,uv.yx*1.21-drift(t*.78));
  float fold=abs(a.r+b.g-1.);
  float lace=1.-smoothstep(.006,.081,fold);
  float water=clamp(p.z/195.,0.,1.);
  float sparkle=effects.z*lace*(.48+.52*a.b)*(1.-shadow)*sun*(1.-.66*water);
  vec3 indirect=base*(1.-occ*.53);
  vec3 lit=indirect*mix(vec3(1.12,1.13,1.08),vec3(.42,.61,.73),shadow*sun);
  lit+=sparkle*(base*.88+vec3(.044,.092,.081));
  // Keep flank patterns readable in deep shadow.
  lit=mix(lit,base,skin*.43);
  return lit+vec3(.10,.30,.27)*haze*effects.y*a.b*(1.-shadow)*sun*(1.-water);
 }`
 const screen=`
 attribute vec2 position;
 varying vec2 uv;
 void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`
 const tile=`
 precision highp float;
 varying vec2 uv;
 void main(){
  // Periodic warped wave trains. The two fields slide independently so
  // the bright folds meet and separate rather than scrolling as a decal.
  vec2 q=uv*6.2831853;
  vec2 p=q+vec2(.2*sin(q.y*3.+q.x)+.13*cos(q.x-q.y*2.),
                 .18*sin(q.x*2.-q.y)+.11*cos(q.y*4.+q.x*2.));
  float a=sin(4.*p.x+2.*p.y)+.43*cos(7.*p.y-3.*p.x);
  float b=cos(p.x-5.*p.y)+.52*sin(p.y*7.+p.x*2.);
  float band=sin(3.*q.x+q.y+.8*sin(2.*q.y+q.x));
  float shaft=.48+.28*band+.16*sin(9.*q.x+q.y+2.*band)+.08*cos(19.*q.x+4.*q.y);
  float sand=sin(q.y*12.+2.6*sin(2.*q.x+q.y)+.9*sin(4.*q.x-q.y));
  gl_FragColor=vec4(.5+.34*a,.5+.32*b,pow(max(shaft,0.),2.),.5+.5*sand);
 }`
 const horizon=`
 precision highp float;
 varying vec2 uv;
 uniform sampler2D overhead,direct;
 uniform vec2 pixel;
 float rise(float z,vec2 d){
  float high=texture2D(overhead,uv+pixel*d).r;
  float farZ=texture2D(overhead,uv+pixel*d*3.).r;
  return max(smoothstep(.006,.09,z-high),.8*smoothstep(.009,.18,z-farZ));
 }
 void main(){
  float z=texture2D(overhead,uv).r;
  float ao=0.;
  for(int i=0;i<8;i++){
   float a=float(i)*.78539816;
   ao+=rise(z,vec2(cos(a),sin(a)));
  }
  gl_FragColor=vec4(texture2D(direct,uv).r,min(1.,ao*.22),z,1.);
 }`
 function create(gl,program,quad,attribute,uni){
  const capture=program(`
   precision highp float;
   attribute vec3 pos;
   uniform float slant;
   varying float distanceToSun;
   ${space}
   void main(){
    float z=pos.z/3.;
    distanceToSun=z/210.;
    vec2 xy=(pos.xy-slant*slope*z+120.)/extent;
    gl_Position=vec4(2.*xy-1.,2.*distanceToSun-1.,1.);
   }`,`
   precision highp float;
   varying float distanceToSun;
   void main(){gl_FragColor=vec4(distanceToSun,0.,0.,1.);}`)
  const waves=program(screen,tile),bake=program(screen,horizon)
  const fbo=gl.createFramebuffer(),depth=gl.createRenderbuffer()
  function texture(unit,repeat=false){
   const tex=gl.createTexture()
   gl.activeTexture(gl.TEXTURE0+unit)
   gl.bindTexture(gl.TEXTURE_2D,tex)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
   const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap)
   return tex
  }
  const atlas=texture(1),water=texture(2,true),direct=texture(3),overhead=texture(4)
  gl.activeTexture(gl.TEXTURE0)
  let width=0,height=0,source,ready=false
  function surface(tex,allocate,w=width,h=height){
   if(allocate){
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.activeTexture(gl.TEXTURE0)
   }
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
   gl.viewport(0,0,w,h)
  }
  function fill(shader){
   gl.useProgram(shader)
   gl.bindBuffer(gl.ARRAY_BUFFER,quad)
   attribute(shader,'position',2,0,0)
   gl.drawArrays(gl.TRIANGLES,0,3)
  }
  function update(terrain,light,draw){
   const size=light?512:1024
   if(ready&&source===terrain&&width===size)return
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
   gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST)
   if(!ready){
    surface(water,true,256,256)
    fill(waves)
    gl.activeTexture(gl.TEXTURE2)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.activeTexture(gl.TEXTURE0)
   }
   const resize=width!==size
   width=size;height=size/2
   gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
   if(resize)gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height)
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
   gl.clearColor(1,1,1,1)
   gl.useProgram(capture)
   for(const tex of [direct,overhead]){
    surface(tex,resize)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(uni(capture,'slant'),tex===direct?1:0)
    draw(buffer=>{
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
     attribute(capture,'pos',3,28,0)
    })
   }
   gl.disable(gl.DEPTH_TEST)
   gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null)
   surface(atlas,resize)
   gl.useProgram(bake)
   gl.uniform1i(uni(bake,'direct'),3);gl.uniform1i(uni(bake,'overhead'),4)
   gl.uniform2f(uni(bake,'pixel'),10/(W+240),10/960)
   fill(bake)
   gl.bindFramebuffer(gl.FRAMEBUFFER,null)
   gl.clearColor(0,0,0,0)
   source=terrain;ready=true
  }
  function bind(shader,effects){
   gl.uniform1i(uni(shader,'relief'),1)
   gl.uniform1i(uni(shader,'swells'),2)
   gl.uniform4fv(uni(shader,'effects'),effects)
  }
  return {update,bind}
 }
 return {create,lighting,shafts}
})()
