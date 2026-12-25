'use strict'
// Detached half-turn test. The first glimpse cannot steer the escape.
// Both possible patches sit at the same distance on one symmetric face.
const RecallTrial=(()=>{
 const [S,B,L,H,D,T,G,R]=typeof module==='undefined'?
  [Sea,Body,Ledges,Hydro,Pain,Touch,Grazing,GrazingTrial]:
  ['sea','body','ledges','hydro','pain','touch','grazing','grazing-trial'].map(k=>require('./'+k))
 const angle=v=>Math.atan2(Math.sin(v),Math.cos(v))
 function swim(pool,original,cruise,mode='own',config={}){
  const {side=1,turn=1,surge=0,taken=false,z=88,radius=64,record=false,limit=100}=config
  const c=structuredClone(original)
  const form=[350,350,180,radius,55,155]
  const bed={x:350-(radius+2)*Math.sqrt(1-((z-180)/157)**2-(22/57)**2),y:350+side*22,z,face:0,next:0}
  const p={...pool,cells:[c],frozen:!config.teach,film:{...pool.film,mode:'recall',beds:[bed]},
   ledges:{...pool.ledges,relief:{forms:[form]}},hydro:{...pool.hydro},web:{waste:0},
   physiology:{...pool.physiology},sea:{...pool.sea,algae:pool.sea.algae.slice(),demand:pool.sea.demand.slice(),debris:pool.sea.debris.slice()}}
  p.sea.algae[S.index(bed)]=1
  Object.assign(c,{age:210,temporal:{asleep:false},gut:{nausea:0},x:bed.x-52,y:350,z,a:0,vz:0,air:1,e:45,intakeWeb:0})
  c.hydro.trim=z;c.body.pressure=B.pressure(z);c.body.hunger=.62
  G.hatch(c);c.graze.cruise={...cruise}
  if(config.trust!=null)c.graze.recall={...G.memory.initial(),trust:config.trust}
  const frames=[]
  let release=null,seen=null,rejected=null,correct=null,error=null,blind=false,removed=false
  let t=0,peak=0
  for(;t<limit;t++){
   p.t=t+1
   T.prepare(p);H.sense(p,c);D.tick(c)
   const m=c.graze.recall
   if(t&&release==null&&Math.abs(c.a)+.8*Math.abs(c.yawRate)>=Math.PI){
    release=t
    if(mode==='erase'||mode==='reflex')m.file=null
    if(taken){bed.next=Infinity;removed=true}
   }
   const escape=t>0&&release==null
   const a={turn:0,dive:0,thrust:.22,targets:[],range:80,meal:-1,evade:escape,integration:{sky:{},next:{}}}
   const f=m?.file
   const predicted=f?{x:c.x+f.front*Math.cos(c.a)-f.side*Math.sin(c.a),
    y:c.y+f.front*Math.sin(c.a)+f.side*Math.cos(c.a),z:c.z+f.down}:null
   // Only the scorer can look up truth. Remove the patch at release
   // while it is behind the swimmer. Its old position stays in the score.
   const target=angle(Math.atan2(bed.y-c.y,bed.x-c.x)-c.a)
   G.plan(p,c,a)
   if(!t){
    if(!a.patch?.file)throw Error('Missing first glimpse')
    if(mode==='swap')a.patch.file.side*=-1
    Object.assign(a,{turn:0,thrust:0,dive:0})
   }else if(escape)Object.assign(a,{turn,thrust:.33,dive:0})
   else{
    if(a.grazing&&seen==null)seen=t-release
    if(a.patch?.event==='empty'&&rejected==null)rejected=t-release
    if(mode==='reflex'&&seen==null&&t-release<20)Object.assign(a,{turn:-turn,thrust:.12})
    if(t===release){
     blind=Math.cos(target)<0
     correct=+(Math.sign(a.turn)===Math.sign(target))
     if(predicted)error=Math.hypot(bed.x-predicted.x,bed.y-predicted.y,bed.z-predicted.z)
    }
   }
   D.reflex(a,D.sense(p,c));L.motor(c,a)
   const flow=R.water(p.ledges.relief,c,surge,true)
   if(record)frames.push({view:a.grazing?.view,x:c.x,y:c.y,z:c.z,a:c.a,visible:!!a.grazing,search:!!a.patch?.search,
    removed,escape,predicted,age:f?.age,empty:rejected!=null,turn:a.turn,thrust:a.thrust,
    pitch:c.pitch,roll:c.roll||0,flow:c.hydro.flow.slice(),yaw:c.yawRate,file:f})
   const speed=(1.25+3*c.g[0])*a.thrust
   L.rotate(c,a,speed);c.a+=c.yawRate
   H.move(p,c,a,speed,flow)
   // Freeze the remembered vector during the turn in this control only.
   if(mode==='stale'&&escape&&f)m.file={...f,age:f.age+1}
   if(mode==='spin'&&escape&&f)m.file=G.memory.advance(f,[0,0,0],c.yawRate,c.pitch,0)
   c.age++
   peak=Math.max(peak,c.pain.levels[0])
   if(c.rim.bumps||rejected!=null)break
  }
  return {release,blind,correct,error,seen,rejected,bite:c.graze.bites,lost:c.graze.scattered,
   ticks:Math.min(t+1,limit),peak,trust:c.graze.recall.trust,turns:c.graze.recall.turns,...(record?{bed,form,frames}:{})}
 }
 // Repeat four independent exposures with the same body. Only trust
 // survives the reset of the physical and sensory state between exposures.
 function teach(pool,c,cruise,taken,turn){
  const lessons=[]
  let trust=.75
  for(let j=0;j<4;j++){
   const q=swim(pool,c,cruise,'own',{trust,teach:true,side:j%2?1:-1,turn,taken})
   lessons.push(trust=q.trust)
  }
  return lessons
 }
 return {swim,teach}
})()
if(typeof module!=='undefined')module.exports=RecallTrial
