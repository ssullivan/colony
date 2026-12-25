'use strict'
// Competitive place cells. The only persistent associations are input,
// lateral and readout weights. Position is integrated in a private frame.
// No coordinates from the basin, history of positions or saved path.
const PlaceCells=(()=>{
 const size=160,scale=320,deep=60
 const depth=p=>180*p/(2-p)
 const clip=x=>Math.min(1,Math.max(-1,x))
 function hatch(){
  return {w:{input:[],link:[],food:[],air:[],taste:[],use:[],avoid:[]},
   x:0,y:0,yaw:0,active:-1,strain:0,engaged:0,dx:0,dy:0,drive:0,climb:0,breath:false}
 }
 function encode(x,y,z){
  return [Math.cos(x/scale),Math.sin(x/scale),Math.cos(y/scale),Math.sin(y/scale),
   Math.cos(z/deep),Math.sin(z/deep)]
 }
 function offset(a,b){
  const d=k=>Math.atan2(a[k]*b[k+1]-a[k+1]*b[k],a[k]*b[k]+a[k+1]*b[k+1])
  return [d(0)*scale,d(2)*scale,d(4)*deep]
 }
 // Cosine tuning on three pairs of grid signals. A depth change
 // recruits a cell about twice as quickly as horizontal travel.
 function winner(w,s){
  let best=-1,loss=12**2
  for(let i=0;i<w.input.length;i++){
   const a=w.input[i]
   const r=2*scale**2*(2-a[0]*s[0]-a[1]*s[1]-a[2]*s[2]-a[3]*s[3])+
    8*deep**2*(1-a[4]*s[4]-a[5]*s[5])
   if(r<loss){loss=r;best=i}
  }
  return best
 }
 function recruit(w,s){
  let i=w.input.length
  if(i===size){
   i=w.use.indexOf(Math.min(...w.use))
   for(const row of w.link)delete row[i]
  }
  if(w.events)for(const channel of w.events)channel[i]=0
  w.input[i]=s;w.link[i]={}
  w.use[i]=1;w.food[i]=w.air[i]=w.taste[i]=w.avoid[i]=0
  return i
 }
 function join(w,i,j){
  if(i<0||i===j)return
  const [x,y,z]=offset(w.input[i],w.input[j])
  // Successful transit potentiates both directions, even when a
  // formerly blocked crossing has opened again.
  w.link[i][j]=w.link[j][i]=Math.exp(-Math.hypot(x,y,2*z)/240)
 }
 function silence(w,i,j){
  w.link[i][j]=w.link[j][i]=-1
  w.avoid[i]=w.avoid[j]=1
 }
 // Suppress local transitions across the face we are pressing on.
 // The sensory direction exists for one update only.
 function close(w,s,angle,lift=0){
  const u=Math.cos(angle),v=Math.sin(angle)
  for(let i=0;i<w.input.length;i++){
   const [x,y,z]=offset(s,w.input[i]),f=x*u+y*v
   if(lift){
    if(x*x+y*y<24**2&&Math.abs(z)<9){
     w.avoid[i]=1
     for(const j in w.link[i]){
      const dz=offset(s,w.input[j])[2]
      if(z*lift<6&&dz*lift>=6)silence(w,i,j)
     }
    }
    continue
   }
   if(Math.abs(z)>11||Math.abs(y*u-x*v)>32||Math.abs(f)>24)continue
   if(f<10)w.avoid[i]=1
   for(const j in w.link[i]){
    const [a,b]=offset(s,w.input[j])
    if(f<9&&a*u+b*v>=9)silence(w,i,j)
   }
  }
 }
 // Reward spreads over excitatory recurrent weights until stable.
 // Only a local gradient is decoded. No itinerary is stored.
 function spread(w,explore=false){
  const value=w.food.map((q,i)=>explore?(1-w.use[i])**2*(1-w.avoid[i]):q>.12?q*Math.max(0,1+w.taste[i]):0)
  for(let t=0;t<value.length;t++){
   let changed=false
   for(let n=0;n<value.length;n++){
    const i=t%2?value.length-1-n:n
    const row=w.link[i]
    for(const j in row){
     const q=value[j]*row[j]
     if(q>value[i]){value[i]=q;changed=true}
    }
   }
   if(!changed)break
  }
  return value
 }
 function cue(m,pressure){
  const {w,active}=m
  if(active<0||m.engaged<.1||!w.input[active])return
  const s=encode(m.x,m.y,depth(pressure))
  let value=spread(w)
  const returning=value[active]>0
  if(!returning){
   if(m.engaged<.5)return
   value=spread(w,true)
  }
  let i=active,prev=-1,point
  for(let k=0;k<4;k++){
   let next=-1,best=value[i]
   for(const j in w.link[i]){
    if(w.link[i][j]<=0||+j===prev)continue
    const q=value[j]
    if(q>best){best=q;next=+j}
   }
   if(next<0){
    if(point||value[i]>0)break
    // No remembered way through. Retreat along recently used connections.
    best=-Infinity
    for(const j in w.link[i])if(w.link[i][j]>0&&+j!==prev){
     const q=-w.use[j]-2*w.avoid[j]
     if(q>best){best=q;next=+j}
    }
   }
   if(next<0)break
   prev=i;i=next;point=offset(s,w.input[i])
   if(Math.hypot(point[0],point[1])>=21||Math.abs(point[2])>6)break
  }
  if(!point)return
  const [x,y,z]=point,u=Math.cos(m.yaw),v=Math.sin(m.yaw)
  return {front:x*u+y*v,side:y*u-x*v,down:z,returning}
 }
 function safe(c,a){
  return !a.rest&&!a.integration?.next.asleep&&!a.integration?.sky.hazard&&!a.evade&&!a.relay&&
   !a.victim&&!a.surfacing&&!a.alarm&&!a.contact?.ascent&&!a.withdraw&&!a.polyp&&!a.grazing&&
   !a.builder?.output&&!a.shadow?.dodge&&a.maneuver==null&&c.body.distress<.3&&c.body.breath<.22&&
   !(a.meal>=0)&&!a.targets?.some(o=>!o.route&&!o.cue&&o.d<45**2)
 }
 function plan(p,c,a,motor){
  const m=c.places?.cells
  if(!m||!p.memory||!p.routes||!p.reinforce||p.frozen||!safe(c,a))return
  const r=cue(m,a.pressure)
  if(!r)return
  const flat=Math.hypot(r.front,r.side),down=Math.abs(r.down)<3?0:r.down
  const move=flat<4&&down?{turn:0,thrust:0,dive:clip(down/6)}:
   motor({range:Math.max(24,Math.hypot(flat,down)),down,bearing:Math.atan2(r.side,r.front)},c.yawRate,c.body.change)
  if(m.engaged>.981&&r.front<0){move.turn=0;move.thrust=-.68}
  Object.assign(a,move)
  a.detour=r
  a.behavior=r.returning?'Following a learned detour':'Retreating from a blocked way'
  delete a.policy;delete a.choice;delete a.journey;delete a.look;delete a.pursuit
 }
 function step(m,sense){
  const {w}=m,{turn,front,side,pressure,near,effort,dive,change,ate,air}=sense
  const s=encode(m.x,m.y,depth(pressure))
  let i=winner(w,s)
  if(i<0)i=recruit(w,s)
  join(w,m.active,i);m.active=i
  for(let j=0;j<w.input.length;j++){
   w.food[j]*=.998;w.air[j]*=.998;w.use[j]*=.997;w.avoid[j]*=.995
   if(w.avoid[j]>.01)for(const k in w.link[j])if(j<+k&&w.link[j][k]<0){
    const q=w.link[j][k]+.0018
    if(q>=0)join(w,j,+k)
    else w.link[j][k]=w.link[k][j]=q
   }
  }
  w.use[i]=1
  if(ate){w.food[i]=1;m.engaged=0}
  if(air)w.air[i]=1
  m.engaged*=.996
  m.yaw+=turn
  const u=Math.cos(m.yaw),v=Math.sin(m.yaw)
  // Leaky velocity and efference traces detect futile pushing even
  // when a reflex alternates between swimming ahead and reversing.
  m.dx=.95*m.dx+front*u-side*v
  m.dy=.95*m.dy+front*v+side*u
  m.drive=.92*m.drive+Math.abs(effort)
  m.climb=.93*m.climb+dive
  const lift=Math.abs(m.climb)>3&&Math.abs(change)<.08&&(!near||Math.abs(m.climb)>m.drive)
  const speed=Math.hypot(m.dx,m.dy)
  const push=!ate&&m.engaged<.93&&speed<11&&(near&&m.drive>2||lift||speed<4&&m.drive>1.5&&w.food.some(q=>q>.14))
  m.strain=push?m.strain+1:Math.max(0,m.strain-1)
  if(m.strain>=12){
   close(w,s,m.yaw,lift?Math.sign(m.climb):0)
   m.engaged=1;m.strain=m.climb=0
  }
  m.x+=front*u-side*v;m.y+=front*v+side*u
  return i
 }
 function learn(p,c,a){
  const b=c.places
  const m=b.cells??=hatch()
  const {front,side,turn}=a.strideCue
  const air=m.breath&&a.breath<.25&&a.ache<.1
  if(a.breath>.6)m.breath=true
  if(air)m.breath=false
  const ate=a.intake>=16
  const near=a.face?.near||Math.max(...a.inputs.slice(6,9))>.69
  const i=step(m,{front,side,turn,pressure:a.pressure,near,effort:a.thrust,dive:a.dive,change:c.body.change,ate,air})
  if(!ate&&a.emptyCell!=null)m.w.food[a.emptyCell]*=.93
  if(c.loop100?.school){
   // Three fading synapses per place cell. They encode recency without
   // retaining event logs, site identifiers or world coordinates.
   const channels=m.w.events??=[[],[],[]]
   for(const channel of channels)for(let j=0;j<channel.length;j++)channel[j]=(channel[j]||0)*.996
   if(ate)channels[0][i]=1
   if(a.feltSting)channels[1][i]=1
   if(m.engaged===1)channels[2][i]=1
  }
  if(ate||air)p.navigation.stored++
  if(ate&&p.navigation.outcomes&&a.swallowed){
   const trace=c.palate.traces.at(-1)
   if(trace)trace.cell=i
  }
  b.travel+=Math.hypot(front,side)
 }
 // Read the strongest recent association of each kind in the fish's
 // own frame. The age signal halves after about 173 navigation updates.
 function tokens(m,pressure){
  if(!m?.w.events)return []
  const result=[],s=encode(m.x,m.y,depth(pressure))
  const u=Math.cos(m.yaw),v=Math.sin(m.yaw)
  for(const [kind,channel] of m.w.events.entries()){
   let i=-1,best=.1
   for(let j=0;j<channel.length;j++)if(channel[j]>best){best=channel[j];i=j}
   if(i<0)continue
   const [x,y,z]=offset(s,m.w.input[i]),dist=Math.hypot(x,y,z)
   if(dist<3||dist>250)continue
   const valence=kind===0?clip(.85+m.w.taste[i]):kind===1?-1:-.8
   result.push([0,1-dist/250,(y*u-x*v)/dist,(x*u+y*v)/dist,z/dist,valence,best,[1,-1,-.5][kind]])
  }
  return result
 }
 function inspect(m,pressure,empty){
  if(!m||m.active<0)return
  const i=m.active,q=m.w.food[i]
  if(q<.145||q>.895)return
  const [x,y,z]=offset(encode(m.x,m.y,depth(pressure)),m.w.input[i])
  const u=Math.cos(m.yaw),v=Math.sin(m.yaw)
  if(empty(x*u+y*v,y*u-x*v,z))return i
 }
 function recall(m,pressure,hunger,air){
  if(!m)return
  const {w}=m,s=encode(m.x,m.y,depth(pressure))
  let best
  for(let i=0;i<w.input.length;i++){
   const food=hunger>=.26&&w.food[i]<.69&&w.food[i]>.145?hunger*w.food[i]*(1+w.taste[i]):0
   const relief=air>=.26&&w.air[i]<.94&&w.air[i]>.145?air*w.air[i]:0
   if(!food&&!relief)continue
   const [x,y,vertical]=offset(s,w.input[i]),distance=Math.hypot(x,y,vertical)
   const value=Math.max(food,relief)/(1+distance/180)
   if(distance<18||distance>310||value<=.034||best&&value<=best.value)continue
   const u=Math.cos(m.yaw),v=Math.sin(m.yaw)
   best={front:x*u+y*v,side:y*u-x*v,vertical,distance,value,kind:food>relief?'meal':'relief',
    confidence:Math.max(w.food[i],w.air[i]),cell:i}
  }
  return best
 }
 return {tokens,hatch,encode,offset,winner,recruit,join,close,spread,cue,plan,step,learn,inspect,recall}
})()
if(typeof module!=='undefined')module.exports=PlaceCells
