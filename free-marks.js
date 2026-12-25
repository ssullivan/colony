'use strict'

// No nest slots, target glyphs, sender IDs or bed state enter the readout.
// The same personal weights score a scene and possible edits to that scene.
const FreeMarks=(()=>{
 const browser=typeof module==='undefined'
 const N=browser?Nests:require('./nests'),H=browser?Habitat:require('./habitat')
 const width=browser?TankWidth:require('./tank-width')
 const wrap=(x,w)=>x-Math.round(x/w)*w
 const clip=x=>Math.max(-1,Math.min(1,x))
 function random(seed){
  let state=seed>>>0
  return ()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
 }
 function enable(w){
  if(w.basins.some(p=>p.nests||!p.social))throw Error('Start a fresh Combined sea for free shell placement')
  N.enable(w,'pulse')
  for(const p of w.basins){
   const s=p.nests,r=random(p.state^0x93af31c7)
   s.mode='free'
   s.free={looks:0,others:0,lessons:0,choices:0,changed:0,steers:0}
   s.objects=[]
   if(p.reef86)s.sites=p.reef86.beds.map(({x,y,z})=>({x,y,z,until:0,loose:0}))
   for(const b of s.sites){
    let n=0
    for(let k=0;k<64&&n<3;k++){
     const a=r()*2*Math.PI,d=19*Math.sqrt(r())
     const o={x:(b.x+d*Math.cos(a)+width)%width,y:(b.y+d*Math.sin(a)+720)%720,z:b.z}
     if(!H.clear(o,3)||p.ledges&&H.ledges.resolve(p.ledges,{...o},3)||
        s.objects.some(q=>Math.hypot(q.x-o.x,q.y-o.y)<7))continue
     s.objects.push({...o,held:null,bed:null,settled:true,vz:0})
     n++
    }
   }
  }
  return w
 }
 // Smooth radial and pair-distance features. Permuting the loose pieces or
 // rotating the whole scene leaves these channels unchanged.
 function encode(points){
  const x=Array(24).fill(0)
  function add(start,d){
   const f=Math.min(11,d/(start?5:3)),k=Math.floor(f)
   x[start+k]+=1-f+k
   if(k<11)x[start+k+1]+=f-k
  }
  for(const [i,a] of points.entries()){
   add(0,Math.hypot(a.front,a.side))
   for(let j=0;j<i;j++)add(12,Math.hypot(a.front-points[j].front,a.side-points[j].side))
  }
  const length=Math.hypot(...x)||1
  return x.map(v=>v/length)
 }
 const value=(weights,x)=>weights?clip(weights.reduce((v,w,i)=>v+w*x[i],0)):0
 function learn(w,x,reward){
  const error=reward-value(w,x)
  for(let i=0;i<x.length;i++)w[i]=clip(w[i]+.36*error*x[i])
 }
 function propose(points,weights,signal,r){
  let best
  for(let i=0;i<12;i++){
   const angle=2*Math.PI*r(),d=Math.sqrt(r())*26
   const point={front:d*Math.cos(angle),side:d*Math.sin(angle)}
   const score=signal*value(weights,encode([...points,point]))
   if(!best||score>best.score)best={...point,score,i}
  }
  return best
 }
 function see(p,c,range){
  let shelf
  for(const b of p.nests.sites){
   const d=wrap(b.x-c.x,width)**2+wrap(b.y-c.y,720)**2+(b.z-c.z)**2
   if(d<range**2&&N.visible(p,c,b,range)){shelf=b;range=Math.sqrt(d)}
  }
  return shelf
 }
 function aim(a,c,x,y,z){
  const angle=Math.atan2(y,x)
  a.turn=clip(3.2*(angle-.8*(c.yawRate||0)))
  a.thrust=Math.abs(angle)>1?.1:Math.max(.14,Math.min(.95,(x-8)/15))
  a.dive=clip(.24*z-.4*(c.vz||0))
 }
 function plan(p,c,a,danger){
  if(c.hunter)return
  const m=c.nest,loaded=m.load!=null
  if(loaded)a.meal=-1
  if(!p.memory||a.integration.next.asleep||a.integration.sky.hazard||a.surfacing||a.evade||
     danger?.dist<72||a.hurt?.severity>.4||c.body.breath>.55||m.held>80){
   if(loaded)a.grip={spill:true}
   return
  }
  const range=Math.min(90,a.range),b=see(p,c,range)
  if(!b){if(loaded)a.grip={spill:true};return}
  const anchor=N.relative(c,c,b),lip=N.relative(c,b,N.lip(p,c))
  if(loaded){
   const pen=m.pen
   if(!pen){a.grip={spill:true};return}
   const u=Math.cos(pen.heading-c.a),v=Math.sin(pen.heading-c.a)
   const x=u*pen.front-v*pen.side,y=v*pen.front+u*pen.side
   aim(a,c,anchor.front+x,anchor.side+y,anchor.down-3)
   if(Math.hypot(lip.front-x,lip.side-y)<(m.held>30?13:7)&&lip.down<=-2&&lip.down>=-10)a.grip={drop:true}
   return
  }
  const points=[],handles=[]
  let pick=-1,best=Infinity
  for(const [i,o] of p.nests.objects.entries()){
   if(o.held!=null||!o.settled||Math.abs(o.z-b.z)>3||
      wrap(o.x-b.x,width)**2+wrap(o.y-b.y,720)**2>44**2||!N.visible(p,c,o,range))continue
   const q=N.relative(c,b,o),d=Math.hypot(q.front-lip.front,q.side-lip.side,q.down-lip.down)
   if(d<best){pick=points.length;best=d}
   points.push(q);handles.push(i)
  }
  if(points.length<2)return
  const x=encode(points),weights=c.temporal.mind.social.w.layout,v=value(weights,x)
  const look=a.layout={x,handles}
  if(a.meal>=0||a.journey||a.withdraw)return
  if(m.impulse&&!m.wait&&c.body.hunger<.75){
   const q=points[pick]
   aim(a,c,anchor.front+q.front,anchor.side+q.side,anchor.down+q.down)
   if(best<=10){
    a.grip={lift:handles[pick]}
    look.pen={...propose(points.filter((_,i)=>i!==pick),weights,m.impulse.sign,
     random(Math.imul(c.id,0x73219)^Math.imul(p.t,0x775931))),heading:c.a}
   }
  }else if(Math.abs(v)>.17&&Math.hypot(anchor.front,anchor.side)>18){
   const sign=Math.sign(v)
   aim(a,c,sign*anchor.front,sign*anchor.side,sign*anchor.down)
   look.steer=true
  }
 }
 function finish(p,c,a){
  if(c.hunter)return
  const m=c.nest,w=c.temporal.mind.social.w,stats=p.nests.free,q=a.layout
  if(!p.memory){
   delete w.layout;delete m.layoutTrace;delete m.impulse;delete m.pen
   return
  }
  if(m.impulse&&!--m.impulse.left)delete m.impulse
  if(m.load==null&&m.pen){delete m.pen;m.wait=80}
  if(q?.pen&&m.load!=null){
   m.pen=q.pen;delete m.impulse
   stats.choices++;if(q.pen.i)stats.changed++
  }
  if(q?.steer)stats.steers++
  if(q&&!m.layoutTrace){
   m.layoutTrace={x:q.x,left:36}
   stats.looks++
   if(q.handles.some(i=>{
    const o=p.nests.objects[i]
    return o.author!=null&&o.author!==c.id&&o.at<p.t
   }))stats.others++
  }
  // A recent meal or scare creates a short opportunity to edit a scene.
  // Only the swimmer's own subsequent experience teaches its readout.
  const reward=a.integration.sky.hazard||a.hurt?.severity>.4?-1:a.swallowed||a.intake>0?1:0
  if(reward)m.impulse={sign:reward,left:100}
  if(m.layoutTrace&&(reward||!--m.layoutTrace.left)){
   if(p.reinforce&&!p.frozen){
    learn(w.layout??=Array(24).fill(0),m.layoutTrace.x,reward)
    stats.lessons++
   }
   delete m.layoutTrace
  }
 }
 return {enable,encode,value,learn,propose,plan,finish}
})()
if(typeof module!=='undefined')module.exports=FreeMarks
