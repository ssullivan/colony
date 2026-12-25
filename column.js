'use strict'

// Positive z points down. Depth is in simulated metres, time in pond ticks.
const Column=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const shoals=typeof module==='undefined'?(typeof ShoalWater==='undefined'?null:ShoalWater):require('./shoal-water')
 const nociception=typeof module==='undefined'?(typeof Pain==='undefined'?null:Pain):require('./pain')
 const sea=typeof module==='undefined'?(typeof Sea==='undefined'?null:Sea):require('./sea')
 const curiosityModel=typeof module==='undefined'?(typeof Curiosity==='undefined'?null:Curiosity):require('./curiosity')
 const kelp=typeof module==='undefined'?(typeof Kelp==='undefined'?null:Kelp):require('./kelp')
 const body=typeof module==='undefined'?(typeof Body==='undefined'?null:Body):require('./body')
 const reef=typeof module==='undefined'?Habitat:require('./habitat.js')
 const zones=typeof module==='undefined'?Regions:require('./regions.js')
 const D=180,names=['Surface','Shallows','Twilight','Deep water','Seabed']
 const levels=[0,25,63,104,149,180]
 const vents=[[152,547],[557,460],[810,310]]
 const siteDepth=[116,21,48,163,90,66]
 const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
 function band(z){return z<25?0:z<63?1:z<104?2:z<149?3:4}
 function draw(p){
  p.tideState=(Math.imul(p.tideState,1664525)+1013904223)>>>0
  return p.tideState/4294967296
 }
 function vent(o){
  if(o.z<105)return 0
  let v=0
  for(const [x,y] of vents)v=Math.max(v,1-((o.x-x)**2+(o.y-y)**2)/6400)
  return v*(o.z-105)/75
 }
 function temperature(o,p){
  const base=24-19*o.z/D+14*vent(o)
  if(!p?.hydro?.senses)return base
  // A daily heating wave fades and lags with depth. A moving front
  // also sweeps across the basin, continuous across the two seams.
  const day=Math.cos(p.t*Math.PI/200-.016*o.z)
  const front=Math.sin(2*Math.PI*(o.x/lakeWidth+o.y/720)-p.t*.009)
  return base+2.4*day*Math.exp(-o.z/42)+1.6*front*Math.exp(-o.z/110)
 }
 function light(p,o){return (p.ledges?.relief?reef.ledges.relief.shade(p.ledges.relief,o):1)*p.weather.light*Math.exp(-o.z/75)*(p.sea?p.sea.transmission[sea.index(o)]:1)*(p.shallows?shoals.light(p.shallows,p.t,o):1)}
 function current(p,o){
  if(!p.currents)return 0
  let flow=.23*Math.sin(o.x/90+p.t/113)*Math.cos(o.y/110)-.85*vent(o)
  if(p.basin?.springs)for(const s of p.basin.springs){
   flow-=.78*Math.min(1,o.z/60)*Math.max(0,1-((o.x-s.x)**2+(o.y-s.y)**2)/100**2)
  }
  return p.curiosity?flow+curiosityModel.flow(p,o):flow
 }
 function hatch(p,c,parent){
  const gene=old=>parent?(p.assay?old:clamp(old+(draw(p)-draw(p))*.15)):.05+.9*draw(p)
  const weight=(v,scale)=>parent?(p.assay?v:clamp(v+(draw(p)-draw(p))*.26,-4,4)):v+(draw(p)-.5)*scale
  c.diving=Array.from({length:7},(_,k)=>gene(parent?.diving[k]))
  // Eight inputs to vertical thrust. The last six weights convert
  // predicted movement into corrections to the brain's two motor outputs.
  const init=[1.6,.72,-2.4,.16,-.4,.12,.1,.04,1.25,.15,.2,.45,.25,.05]
  c.fins=init.map((v,j)=>weight(parent?parent.fins[j]:v,j<3 ? .9 : .38))
  c.z=parent?parent.z:6+draw(p)*164
  c.vz=0;c.air=1
 }
 // Spend the same draws on every attempted spawn, including rejected
 // ones. Harvest in one pond must not shift later depth or vent draws.
 function place(p,f){
  if(f?.z!=null)return
  const r=draw(p),v=draw(p),xOffset=draw(p),yOffset=draw(p)
  if(!f)return
  if(f.site!=null)f.z=clamp(siteDepth[f.site]+26*(r-.5),3,D-3)
  else{
   if(r<.12){
    const [x,y]=vents[Math.floor(v*vents.length)]
    f.x=x+70*(xOffset-.5);f.y=y+70*(yOffset-.5);f.z=170;f.mineral=true
    reef.relocate(f,3)
   }else f.z=4+164*r*r
  }
 }
 function init(p){
  p.column=true;p.authority='evolved';p.tideState=(p.state^0xbb67ae85)>>>0
  for(const c of p.cells){
   hatch(p,c)
   if(c.sites)for(const [i,s] of Object.entries(c.sites))s.z=siteDepth[i]
  }
  for(const f of p.food)place(p,f)
  const original=p.field
  p.field=Array(3*N).fill(0)
  for(let j=0;j<reef.N;j++)for(let k=0;k<3;k++){
   const i=voxel({x:(j%reef.cols+.5)*16,y:(Math.floor(j/reef.cols)+.5)*16,z:52})
   p.field[i+k*N]=Math.max(p.field[i+k*N],original[j+k*reef.N])
  }
 }
 function drift(p,f){
  place(p,f)
  if(f.site!=null||f.bed86!=null||f.ground!=null||f.mineral||f.bud!=null)return
  const fall=f.kind===0?-.09:f.kind===2?.22:.05
  const flow=p.liquid?reef.fluid(p,f):null
  f.z=clamp(f.z+fall+(flow?flow.z:current(p,f)),2,D-2)
  if(f.z>=120&&!reef.clear(f,3))f.z=119
  if(flow)reef.drift(p,f,3,flow.x,flow.y,false)
  else if(p.currents)reef.drift(p,f,3)
 }
 function reach(contrast,base,dark,opacity){
  return Math.max(12,Math.max(16,base*(.23+.2*dark+.92*contrast))*Math.exp(-opacity))
 }
 function sight(p,c,base,bonus=0){
  const dark=c.diving[5],sun=light(p,c)
  const contrast=c.hydro?.skin?.contrast
  const sensitivity=contrast==null ? .48+.34*dark+.44*sun : .23+.2*dark+.92*contrast
  const range=Math.max(contrast==null?24:16,base*zones.sites[zones.zone(c)][4]*sensitivity)+bonus
  if(!p.sea)return range
  const i=sea.index(c)
  const canopy=p.forest?kelp.density(p,c):0
  return Math.max(contrast==null?18:12,range*Math.exp(-.85*p.sea.algae[i]-.45*p.sea.debris[i]-.52*canopy-(p.sea.silt?.[i]||0)-(p.shallows?shoals.opacity(p.shallows,p.t,c):0)))
 }
 function command(p,c,a){
  const target=a.choice?.target||a.targets?.[0]
  const dz=target?.z||0
  a.startDepth=c.z
  const skin=c.hydro?.skin
  const input=[clamp(dz/23,-1,1)*(a.evade?-1:1),c.body?body.pressure(c.diving[0]*D)-c.body.pressure:c.diving[0]-c.z/D,
   c.body?.distress??Math.max(0,.65-c.air),(skin?.light??light(p,c))-.35,c.body?.change??c.vz/2,skin?.warmth??(temperature(c)-14)/12,
   a.deep?.features[0]??a.hidden[0],1]
  let sum=0
  for(let k=0;k<input.length;k++)sum+=input[k]*c.fins[k]
  a.dive=Math.tanh(sum)
 }
 function swim(p,c,a){
  const [,buoyancy,,fin]=c.diving
  const temp=temperature(c)
  const effort=a.dive*(.55+1.35*fin)
  // Rotate fin force between depth and the lateral body axis. The
  // full stroke still costs energy, including when the animal banks.
  const vertical=c.bank?effort*Math.cos(c.roll):effort
  if(c.bank)a.sideForce=-effort*Math.sin(c.roll)
  const speed=vertical+(.5-buoyancy)*.8+current(p,c)+(a.axial??0)
  c.vz=.66*c.vz+.34*speed
  const previous=c.z
  c.z=clamp(c.z+c.vz,3,D-3)
  if(c.pain&&previous+c.vz>D-3)nociception.strike(c,0,0,1,c.vz)
  if(c.z>=120&&!reef.clear(c,7)){
   if(c.pain)nociception.strike(c,0,0,1,c.vz)
   c.z=119
  }
  if(p.ledges&&reef.ledges.resolve(p.ledges,c,7))a.bump=true
  c.vz=c.z-previous
  metabolism(p,c,a,effort,temp)
 }
 function metabolism(p,c,a,effort,temp){
  const [,,storage,fin,tolerance,dark]=c.diving
  const stress=Math.max(0,Math.abs(temp-15)-4-7*tolerance)
  if(c.body)body.exchange(p,c,a,effort,vent(c))
  else{
   const demand=.0021+.001*a.thrust+.002*Math.abs(effort)
   const oxygen=clamp(1-c.z/148)+.17*vent(c)
   c.air=clamp(c.air+(.0065*oxygen-demand)/(.65+storage*1.5))
  }
  c.e-=.012*effort**2+.003*stress+.006*(storage+tolerance+dark+fin)+.35*clamp(1-c.air/.14)
 }
 // The neural readout sees the forecast error in body coordinates.
 // It never receives the index of the best preset or its motor values.
 function steer(p,c,a,target,projected){
  const [turn,thrust]=a.base
  const gate=p.authority==='planner'?1:p.authority==='neural'?0:c.diving[6]
  let u=turn,v=thrust
  if(projected){
   const dx=target.x-projected.x,dy=target.y-projected.y
   const size=Math.max(12,Math.hypot(dx,dy)),f=c.fins
   const side=(dy*Math.cos(c.a)-dx*Math.sin(c.a))/size*(a.evade?-1:1)
   const forward=(dx*Math.cos(c.a)+dy*Math.sin(c.a))/size*(a.evade?-1:1)
   const state=a.deep?.features[1]??a.hidden[1]
   u=Math.tanh(turn+f[8]*side+f[9]*forward+f[10]*state)
   v=clamp(thrust+f[11]*forward+f[12]*Math.abs(side)+f[13]*state)
  }
  a.gate=gate
  a.turn=u+gate*(a.choice.turn-u)
  a.thrust=v+gate*(a.choice.thrust-v)
  if(!gate){a.choice={...a.choice,index:0,key:a.choice.key-a.choice.index};delete a.policy}
 }
 // Eight layers with reflecting surface, bottom and reef boundaries.
 const X=lakeWidth/30,Y=24,L=8,S=X*Y,N=S*L
 const voxel=o=>Math.floor(o.x/30)+X*Math.floor(o.y/30)+S*clamp(Math.floor(o.z*L/D),0,L-1)
 const scratch=new Float64Array(6*N)
 const sites=Array.from({length:N},(_,i)=>{
  const x=(i%X+.5)*30,y=(Math.floor(i/X)%Y+.5)*30,z=(Math.floor(i/S)+.5)*D/L
  const tile=reef.tiles[reef.index(x,y)]
  return {x,y,z,u:tile.u,v:tile.v,solid:z>=120&&tile.solid}
 })
 sites.forEach((o,i)=>{
  const j=i%S
  o.edges=[i+(i%X?-1:X-1),i+(i%X===X-1?1-X:1),i+(j<X?S-X:-X),i+(j>=S-X?X-S:X),i-S,i+S]
   .map(k=>k<0||k>=N||sites[k].solid?i:k)
 })
 // Independent diffusion and survival per four-tick update. Older
 // water columns retain the original three identical fields.
 const diffusion=[.096,.065,.108,.045,.075,.10],persistence=[.93,.97,.83,.987,.89,.76]
 // In a dispersed school most water carries no signal. A four-tick
 // update reads just the six immediate neighbors. Include the whole
 // stencil of every nonzero voxel, with no new concentration cutoff.
 const touched=new Uint8Array(N),work=new Int32Array(N)
 function mix(p){
  const field=p.field,sparse=p.basin?.id!=null
  let n=N
  if(sparse){
   touched.fill(0);n=0
   for(let i=0;i<N;i++){
    if(!(field[i]||field[i+N]||field[i+2*N]||field[i+3*N]||field[i+4*N]||field[i+5*N]))continue
    if(!touched[i]){touched[i]=1;work[n++]=i}
    for(const j of sites[i].edges)if(!touched[j]){touched[j]=1;work[n++]=j}
   }
  }
  for(let row=0;row<n;row++){
   const i=sparse?work[row]:row
   const o=sites[i]
   if(o.solid)continue
   const [l,r,t,b,u,d]=o.edges
   const stream=p.liquid?reef.fluid(p,o):p.anticipation?reef.stream(p,o.z):null
   const vx=p.liquid?stream.x:o.u+(stream?.x||0),vy=p.liquid?stream.y:o.v+(stream?.y||0)
   const flow=(p.liquid?stream.z:current(p,o))*4*L/D
   const rate=p.liquid?Math.min(1,.32/(Math.abs(flow)+(Math.abs(vx)+Math.abs(vy))*4/30||1)):1
   for(let k=0;k<field.length;k+=N){
    const v=field[k+i]
    const spread=(field[k+l]+field[k+r]+field[k+t]+field[k+b]+field[k+u]+field[k+d]-6*v)*(p.language?diffusion[k/N]:.096)
    const carry=p.currents?(Math.abs(vx)*(field[k+(vx>0?l:r)]-v)+Math.abs(vy)*(field[k+(vy>0?t:b)]-v))*4/30+Math.abs(flow)*(field[k+(flow>0?u:d)]-v):0
    const next=(v+spread+rate*carry)*(p.language?persistence[k/N]:.93)
    scratch[i+k]=next<.00002?0:next
   }
  }
  if(sparse){
   for(let row=0;row<n;row++)for(let i=work[row];i<field.length;i+=N)field[i]=scratch[i]
  }else for(let i=0;i<field.length;i++)field[i]=scratch[i]
 }
 function sample(o){
  const i=voxel(o)
  return sites[i].solid?sites[i].edges[4]:i
 }
 // Cache one batch outside the simulation state for the inspector. Rebuild
 // the same voxel without other swimmers' newest doses, including saturation.
 const fresh=new WeakMap()
 function deposit(p,batch){
  const sites=new Map()
  for(let j=0;j<batch.length;j+=2){
   const c=batch[j],i=sample(c),out=batch[j+1]
   if(!sites.has(i))sites.set(i,{prior:Array.from({length:p.language?6:3},(_,k)=>p.field[i+k*N]),doses:new Map()})
   sites.get(i).doses.set(c.id,out)
   emit(p,c,out)
  }
  fresh.set(p,{t:p.t,sites})
 }
 function withoutPeers(p,c){
  const batch=fresh.get(p)
  if(!p.signals||batch?.t!==p.t)return null
  const i=sample(c),group=batch.sites.get(i)
  if(!group)return null
  const own=group.doses.get(c.id)
  const scent=group.prior.map((v,k)=>Math.min(1,v+.23*(own?.[k]??0)))
  return scent.some((v,k)=>p.field[i+k*N]>v)?scent:null
 }
 function emit(p,c,out,amount=.23){
  fresh.delete(p)
  const i=sample(c)
  for(let k=0;k<out.length&&i+k*N<p.field.length;k++)p.field[i+k*N]=Math.min(1,p.field[i+k*N]+amount*out[k])
 }
 function sense(p,c,inputs){
  if(!p.signals||p.muteScent)return
  if(p.probeScent){
   for(let k=0;k<3;k++)inputs[9+k]=p.probeScent[k]
   return
  }
  const i=sample(c)
  for(let k=0;k<3;k++)inputs[9+k]=p.field[i+k*N]
 }
 return {D,N,levels,names,vents,band,sites,voxel,sample,temperature,current,light,init,hatch,place,drift,reach,sight,command,swim,metabolism,steer,mix,emit,sense,deposit,withoutPeers}
})()
if(typeof module!=='undefined')module.exports=Column
