'use strict'
// Staggered 3D finite-volume grid. Velocity k lives on each cell's
// positive k face. Horizontal seams wrap, the surface and bed are sealed.
const Liquid=(()=>{
 const width=typeof module==='undefined'?TankWidth:require('./tank-width')
 const h=30,X=width/h,Y=24,Z=6,S=X*Y,N=S*Z,period=4
 const vector=()=>new Float64Array(N),triple=fn=>[fn(),fn(),fn()]
 const sites=Array.from({length:N},(_,i)=>({x:h*(i%X+.5),y:h*(Math.floor(i/X)%Y+.5),z:h*(Math.floor(i/S)+.5)}))
 const edges=Array.from({length:6},()=>new Int32Array(N)),parity=[[],[]]
 for(let i=0;i<N;i++){
  const x=i%X,y=Math.floor(i/X)%Y,z=Math.floor(i/S)
  edges[0][i]=i+(x? -1:X-1);edges[1][i]=i+(x===X-1?1-X:1)
  edges[2][i]=i+(y?-X:S-X);edges[3][i]=i+(y===Y-1?X-S:X)
  edges[4][i]=z?i-S:i;edges[5][i]=z===Z-1?i:i+S
  parity[(x+y+z)&1].push(i)
 }
 const cache=new WeakMap()
 function geometry(p){
  const H=typeof module==='undefined'?Habitat:require('./habitat')
  const terrain=p.ledges,solid=o=>!H.clear(o,0)||!!(terrain&&H.ledges.blocked(terrain,o,0,0,0))
  const dry=sites.map(solid),mask=triple(()=>new Uint8Array(N))
  for(let k=0;k<3;k++){
   const dx=+(k===0)*h,dy=+(k===1)*h,dz=+(k===2)*h
   for(let i=0;i<N;i++){
    const j=edges[2*k+1][i],o=sites[i]
    if(i===j||dry[i]||dry[j])continue
    if(!H.blocked(o,dx,dy,dx*dx+dy*dy,dz,terrain))mask[k][i]=1
   }
  }
  return mask
 }
 function stencil(mask){
  const near=edges.map(e=>e.slice()),inv=vector()
  for(let i=0;i<N;i++){
   let n=0
   for(let j=0;j<6;j++){
    if(!(j===4&&i<S)&&mask[j>>1][j%2?i:edges[j][i]])n++
    else near[j][i]=i
   }
   inv[i]=n?1/n:0
  }
  return {near,inv,mask,center:triple(vector),next:triple(vector),pressure:vector(),div:vector()}
 }
 function grid(p){
  const state=p.liquid
  if(!cache.has(state))cache.set(state,stencil(geometry(p)))
  return cache.get(state)
 }
 // Trilinear interpolation and its transpose share the same weights.
 function component(v,k,x,y,z,add){
  x=x/h-(k===0?1:.5);y=y/h-(k===1?1:.5);z=z/h-(k===2?1:.5)
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
  const i=(a%X+X)%X,j=(b%Y+Y)%Y
  x-=a;y-=b;z-=c
  let value=0
  for(let l=0;l<2;l++){
   if(k===2&&(c+l<0||c+l>=Z))continue
   const base=S*Math.max(0,Math.min(Z-1,c+l))
   for(let m=0;m<2;m++){
    const row=base+X*((j+m)%Y),w=(l?z:1-z)*(m?y:1-y)
    const lo=row+i,hi=row+(i+1)%X
    if(add==null)value+=w*((1-x)*v[lo]+x*v[hi])
    else{v[lo]+=add*w*(1-x);v[hi]+=add*w*x}
   }
  }
  return value
 }
 function sample(p,o,z=o.z){
  if(!p.currents)return {x:0,y:0,z:0}
  const v=p.liquid.v
  return {x:component(v[0],0,o.x,o.y,z),y:component(v[1],1,o.x,o.y,z),z:component(v[2],2,o.x,o.y,z)}
 }
 // A propulsive jet and an opposed body force. Deposit after all fish
 // have read the same water. A wall can absorb part of the pair.
 function kick(p,c,a){
  if(!p.currents||!p.liquid.wakes||a.rest)return
  const power=a.thrust*Math.abs(a.thrust),fin=a.dive*Math.abs(a.dive)
  if(Math.abs(power)+Math.abs(fin)<.01)return
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
  const lift=.035*fin,thrust=.075*power,beat=.045*Math.abs(power)*Math.sin(c.stroke??0)
  const horizontal=thrust*cp-lift*sp
  p.liquid.kicks.push([c.x,c.y,c.z,u*cp,v*cp,sp,
   horizontal*u-beat*v,horizontal*v+beat*u,thrust*sp+lift*cp])
 }
 function deposit(v,kicks){
  for(const q of kicks)for(const side of [-1,1]){
   const distance=side<0?-24:9
   for(let k=0;k<3;k++)component(v[k],k,q[0]+distance*q[3],q[1]+distance*q[4],
    q[2]+distance*q[5],side*q[6+k])
  }
 }
 function divergence(v,out){
  const [x,y,z]=v,[l,,t,,a]=edges
  let square=0
  for(let i=0;i<N;i++){
   const d=x[i]-x[l[i]]+y[i]-y[t[i]]+z[i]-(i<S?0:z[a[i]])
   out[i]=d;square+=d*d
  }
  return Math.sqrt(square/N)/h
 }
 // Project face velocities using a red-black pressure solve. Self links
 // impose zero normal flux. Only open faces enter the Laplacian.
 function project(v,g,iterations){
  const {near,inv,pressure:q,div,mask}=g,[l,r,t,b,a,d]=near
  for(let k=0;k<3;k++)for(let i=0;i<N;i++)v[k][i]*=mask[k][i]
  const before=divergence(v,div)
  q.fill(0)
  for(let n=0;n<iterations;n++)for(const cells of parity){
   for(let j=0;j<cells.length;j++){
    const i=cells[j]
    const lap=q[l[i]]+q[r[i]]+q[t[i]]+q[b[i]]+q[a[i]]+q[d[i]]-6*q[i]
    q[i]+=1.42*(lap-div[i])*inv[i]
   }
  }
  for(let k=0;k<3;k++){
   const plus=near[2*k+1]
   for(let i=0;i<N;i++)v[k][i]+=q[i]-q[plus[i]]
  }
  return {before,after:divergence(v,div)}
 }
 function forcing(p,g,ambient){
  const target=g.next
  for(let i=0;i<N;i++){
   const u=ambient(p,sites[i])
   target[0][i]=u.x;target[1][i]=u.y;target[2][i]=u.z
  }
  return target
 }
 // Explicit upwind advection with a local CFL bound and viscosity.
 // Background tides drive the current gradually after initialization.
 function advance(v,g,target,kicks,initial=false){
  const {mask,center}=g,[l,r,t,b,a,d]=edges
  for(let k=0;k<3;k++)for(let i=0;i<N;i++){
   const prior=i<S&&k===2?0:v[k][edges[2*k][i]]
   center[k][i]=(prior+v[k][i])*.5
  }
  const [x,y,z]=center
  for(let k=0;k<3;k++){
   const w=v[k],u=target[k],plus=edges[2*k+1],next=g.div
   for(let i=0;i<N;i++){
    if(!mask[k][i]){next[i]=0;continue}
    const j=plus[i],force=.5*(u[i]+u[j])
    if(initial){next[i]=force;continue}
    const vx=.5*(x[i]+x[j]),vy=.5*(y[i]+y[j]),vz=.5*(z[i]+z[j])
    const q=w[i],speed=Math.abs(vx)+Math.abs(vy)+Math.abs(vz)
    const adv=Math.abs(vx)*(w[vx>0?l[i]:r[i]]-q)+Math.abs(vy)*(w[vy>0?t[i]:b[i]]-q)+
     Math.abs(vz)*(w[vz>0?a[i]:d[i]]-q)
    const diffusion=w[l[i]]+w[r[i]]+w[t[i]]+w[b[i]]+w[a[i]]+w[d[i]]-6*q
    next[i]=q+Math.min(period/h,.78/(speed||1))*adv+.014*diffusion+.09*(force-q)
   }
   for(let i=0;i<N;i++)w[i]=next[i]
  }
  deposit(v,kicks)
  return project(v,g,initial?48:20)
 }
 function solve(p,initial=false){
  const state=p.liquid,g=grid(p)
  const hydro=typeof module==='undefined'?Hydro:require('./hydro')
  const target=forcing(p,g,hydro.ambient)
  state.residual=advance(state.v,g,target,state.kicks,initial)
  state.kicks.length=0;state.steps++
 }
 function tick(p){
  const s=p.liquid
  if(!p.currents){s.kicks.length=0;return}
  if((p.t-s.since+(p.basin?.i??0))%period===0)solve(p)
 }
 function initialize(p,wakes=true){
  p.liquid={v:triple(()=>Array(N).fill(0)),since:p.t,kicks:[],steps:0,wakes}
  solve(p,true)
 }
 function enable(w,wakes=true){
  for(const p of w.basins){
   if(!p.hydro)throw Error('Dynamic water needs a swimming body')
   if(!p.liquid)initialize(p,wakes)
  }
  return w
 }
 return {h,X,Y,Z,N,period,sites,geometry,stencil,grid,component,sample,kick,deposit,divergence,project,forcing,advance,solve,tick,initialize,enable}
})()
if(typeof module!=='undefined')module.exports=Liquid
