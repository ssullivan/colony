'use strict'

// Shells are durable, non-food objects. Each belongs to exactly one basin
// and has a single authoritative entry, even while in a swimmer's mouth.
const Nests=(()=>{
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const wrap=(x,w)=>x-w*Math.round(x/w)
 const clip=x=>Math.max(-1,Math.min(1,x))
 const delta=(a,b)=>[wrap(b.x-a.x,960),wrap(b.y-a.y,720),b.z-a.z]
 const distance=(a,b)=>Math.hypot(...delta(a,b))
 const radius=15,life=150
 function mind(){
  return {load:null,trace:0,inhibit:0,attempts:0,success:0,placed:0,skips:0,
   site:null,start:null,wait:0,held:0,last:null}
 }
 function reset(m){m.trace=0;m.site=m.start=null}
 // A pulse follows a successful placement. This variable has no clock
 // input. The learned bias changes only when a brace is actually tried.
 function pulse(m,mode,t){
  m.start??=t
  m.trace+=.28*(1-m.trace)
  if(mode==='timer')return 1-Math.exp(-(t-m.start)/100)
  return mode==='blank'?0:m.trace
 }
 function brace(m,signal){
  return signal>=m.inhibit
 }
 function feedback(m,signal,secure){
  m.attempts++
  if(secure){
   m.success++
   m.inhibit*=.96
  }else m.inhibit=Math.min(.83,Math.max(m.inhibit,signal+.045))
 }
 function enable(w,mode='pulse'){
  if(!['pulse','timer','blank'].includes(mode))throw Error('Unknown nest memory')
  for(const p of w.basins){
   if(p.nests)continue
   const s=p.nests={mode,sites:[],objects:[],lifts:0,drops:0,placed:0,attempts:0,finished:0,skips:0,spills:0,log:[]}
   for(const c of p.cells)c.nest=mind()
   for(const b of p.forest.beds){
    const i=s.sites.length
    const site={x:b.x,y:b.y,z:Math.min(98,b.top+18),until:0,loose:0,need:2+(p.state>>>0)%3}
    // Leave room for the circular shelf, including all material on it.
    if(p.ledges?.walls.some(w=>Math.abs(w.x-b.x)<68&&Math.abs(w.y-b.y)<160))continue
    if(s.sites.some(o=>distance(o,site)<100))continue
    s.sites.push(site)
    for(let j=0;j<7;j++){
     const a=i+j*2*Math.PI/7,r=30+(j%3)*4
     s.objects.push({x:b.x+r*Math.cos(a),y:b.y+r*Math.sin(a),z:site.z,
      held:null,bed:null,settled:true,vz:0})
    }
   }
  }
  return w
 }
 function log(p,c,what){
  const a=p.nests.log
  a.unshift({t:p.t,id:c.id,what})
  if(a.length>10)a.pop()
 }
 function visible(p,c,o,r){
  const [x,y,z]=delta(c,o),d=x*x+y*y
  return d+z*z<=r*r&&!H.blocked(c,x,y,d,z,p.ledges)
 }
 function lip(p,c){
  const pitch=c.pitch||0,size=(c.age<180?.81:1.03)*(1+.24*c.g[0])
  const reach=13*size*Math.cos(pitch)
  for(let f=1;f>0;f-=.25){
   const o={x:(c.x+f*reach*Math.cos(c.a)+960)%960,y:(c.y+f*reach*Math.sin(c.a)+720)%720,
    z:Math.max(3,Math.min(177,c.z+f*13*size*Math.sin(pitch)/3))}
   if(H.clear(o,3)&&visible(p,c,o,22)&&(!p.ledges||!H.ledges.resolve(p.ledges,o,3)))return o
  }
  return {x:c.x,y:c.y,z:c.z}
 }
 function cover(p,c){
  return p.nests.sites.some(b=>b.until>p.t&&distance(c,b)<=20)
 }
 function load(p,c,index){
  const o=p.nests.objects[index],m=c.nest
  if(!o||o.held!=null||o.roll||o.bed!=null||m.load!=null||distance(lip(p,c),o)>9||!visible(p,c,o,24))return false
  o.held=c.id;o.settled=false;o.vz=0
  m.load=index;m.held=0
  Object.assign(o,lip(p,c))
  p.nests.lifts++
  log(p,c,'picked up a shell')
  return true
 }
 function release(p,c,spill=false){
  const s=p.nests,m=c.nest
  if(m.load==null)return
  const o=s.objects[m.load]
  if(o.held!==c.id)throw Error('Shell ownership mismatch')
  Object.assign(o,lip(p,c))
  m.load=o.held=null
  o.vz=0;o.settled=false
  s.drops++
  if(spill){s.spills++;log(p,c,'let go');return}
  const i=s.sites.findIndex(b=>b.until<=p.t&&distance(b,o)<=radius)
  if(i<0){log(p,c,'dropped a shell');return}
  const b=s.sites[i]
  // A shell pressed into the woven rim stays there. The structure alone
  // knows how many shells are supporting it, including a neighbour's work.
  o.bed=i;o.settled=true;o.z=b.z;b.loose=p.t+450
  if(m.site!==i){reset(m);m.site=i}
  m.placed++;s.placed++
  const signal=pulse(m,s.mode,p.t)
  if(!brace(m,signal)){
   m.skips++;s.skips++;m.last='Collect again'
   log(p,c,'added a shell and kept building')
   return signal
  }
  const secure=s.objects.filter(x=>x.bed===i).length>=b.need
  feedback(m,signal,secure)
  if(s.mode==='blank')m.inhibit=0
  s.attempts++;c.e-=.32
  if(secure){
   b.until=p.t+life;s.finished++
   m.last='The rim held';log(p,c,'braced a shelter')
   reset(m);m.wait=45
  }else{
   m.last='The rim slipped';log(p,c,'tested a loose rim')
   m.wait=6
  }
  return signal
 }
 function leave(p,c){
  if(!c.nest)return
  release(p,c,true);reset(c.nest)
 }
 function tick(p){
  const s=p.nests
  for(const [i,b] of s.sites.entries()){
   if((b.until||b.loose)!==p.t)continue
   b.until=b.loose=0
   // When the woven shelf gives way, its pieces roll back outwards.
   for(const [j,o] of s.objects.entries())if(o.bed===i){
    o.bed=null;o.settled=false
    o.roll={x:b.x+34*Math.cos(j*2.4),y:b.y+34*Math.sin(j*2.4),steps:24}
   }
   for(const c of p.cells)if(c.nest.site===i)reset(c.nest)
  }
  for(const o of s.objects){
   if(o.held!=null||o.settled)continue
   if(o.roll){
    const r=o.roll
    o.x+=(r.x-o.x)/r.steps;o.y+=(r.y-o.y)/r.steps
    if(!--r.steps){o.settled=true;delete o.roll}
    continue
   }
   // Loose pieces sink until they meet a shelf, ledge, reef or floor.
   const z=o.z
   o.vz=Math.min(2,o.vz+.2)
   o.z=Math.min(177,z+o.vz)
   for(const b of s.sites)if(z<=b.z&&o.z>=b.z&&Math.hypot(b.x-o.x,b.y-o.y)<46){
    o.z=b.z;o.settled=true
   }
   if(!H.clear(o,3)){o.z=z;o.settled=true}
   if(o.z===177||p.ledges&&H.ledges.resolve(p.ledges,o,3))o.settled=true
  }
 }
 function plan(p,c,a,danger){
  const m=c.nest,s=p.nests,loaded=m.load!=null
  if(loaded)a.meal=-1
  if(c.hunter||a.integration?.next.asleep||a.integration?.sky.hazard||
     danger?.dist<72||a.surfacing||a.evade||a.hurt?.severity>.4||c.body.breath>.55||
     c.body.hunger>.77||m.held>96){
   if(loaded)a.grip={spill:true}
   return
  }
  if(!loaded&&(m.wait||a.meal>=0||c.body.hunger>.62))return
  const range=Math.min(95,a.range)
  let target,best=range,which
  // Only resolved, unoccluded sites and material can guide the approach.
  for(const [i,b] of s.sites.entries()){
   if(b.until>p.t||!visible(p,c,b,range))continue
   if(loaded){
    const d=distance(c,b)
    if(d<best){best=d;target=b}
   }else{
    for(const [j,o] of s.objects.entries()){
     if(o.bed!=null||o.held!=null||o.roll||Math.abs(o.x-b.x)>48||Math.abs(o.y-b.y)>48||distance(o,b)>48)continue
     const d=distance(c,o)
     if(d<best&&visible(p,c,o,range)){target=o;best=d;which=j}
    }
   }
  }
  if(!target)return
  const [x,y,z]=delta(c,target),angle=Math.atan2(y,x)-c.a
  const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
  a.turn=clip(turn*2.8)
  a.thrust=Math.abs(turn)>1?.09:Math.min(.94,Math.max(.16,(best-9)/16))
  a.dive=clip(z*.27-c.vz*.35)
  if(distance(lip(p,c),target)<(loaded?radius:9))a.grip=loaded?{drop:true}:{lift:which}
 }
 function commit(p,c,a){
  const m=c.nest
  if(m.wait)m.wait--
  if(a.grip?.spill)release(p,c,true)
  else if(a.grip?.drop)a.placement=release(p,c)
  else if(a.grip?.lift!=null)load(p,c,a.grip.lift)
  if(m.load!=null){
   m.held++;c.e-=.014
   a.stride=(a.stride??1)*.78
  }else m.held=0
 }
 function follow(p,c){
  if(c.nest.load!=null)Object.assign(p.nests.objects[c.nest.load],lip(p,c))
 }
 return {enable,mind,pulse,brace,feedback,reset,lip,cover,load,release,leave,tick,plan,commit,follow,life,radius}
})()
if(typeof module!=='undefined')module.exports=Nests
