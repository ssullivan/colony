'use strict'

// Vectors are forward/right in the swimmer's frame. The navigation
// memory never receives a map, an animal position or a bed identifier.
const Places=(()=>{
 const kelp=typeof module==='undefined'?Kelp:require('./kelp')
 const cells=typeof module==='undefined'?PlaceCells:require('./place-cells')
 const limit=6,life=960
 const clamp=x=>Math.max(0,Math.min(1,x))
 function hatch(c){
  c.places={records:[],relief:false,travel:0,corrections:0}
 }
 function enable(p,mode='landmarks'){
  if(p.navigation||!p.outcomes)return p
  kelp.enable(p)
  p.navigation={mode,since:p.t,stored:0,corrections:0,meals:0,relief:0,guided:0}
  for(const c of p.cells)hatch(c)
  return p
 }
 // Compare each remembered offset with the view. Ignore a large mismatch
 // or two equally plausible matches. No read can modify a stored vector.
 function locate(r,view,correct){
  let best=104**2,next=Infinity,match=null
  if(correct)for(const anchor of r.anchors)for(const seen of view){
   if(seen.kind!==anchor.kind)continue
   const front=seen.front-anchor.front,side=seen.side-anchor.side
   const error=(front-r.front)**2+(side-r.side)**2
   if(error<best){
    next=best;best=error;match={front,side}
   }else if(error<next)next=error
  }
  const fixed=!!match&&best+64<next
  const gain=fixed?Math.min(.82,.12+r.uncertainty/32):0
  const front=fixed?r.front+gain*(match.front-r.front):r.front
  const side=fixed?r.side+gain*(match.side-r.side):r.side
  return {front,side,fixed,gain,shift:fixed?gain*Math.sqrt(best):0}
 }
 function recall(p,c,view,hunger){
  if(!p.memory||!p.routes||p.navigation.mode==='none')return
  const b=c.body
  if(p.navigation.trail&&c.hydro?.eye)
   return cells.recall(c.places.cells,b.pressure,hunger,clamp(b.breath*.86+b.distress))
  let best
  for(const r of c.places.records){
   const age=p.t-r.at
   const meal=r.kind==='meal'
   if(age<(meal?(c.strategy?.delay??190):35)||age>life)continue
   const need=meal?hunger:clamp(b.breath*.86+b.distress)
   if(need<.26)continue
   const position=locate(r,view,p.navigation.mode==='landmarks')
   const vertical=150*(r.pressure-b.pressure)
   const distance=Math.hypot(position.front,position.side,vertical)
   if(distance<18||distance>310)continue
   const confidence=(1-age/(life+200))/(1+(position.fixed?6:r.uncertainty)/55)
   const outcome=meal&&p.navigation.outcomes?r.outcome??0:0
   const value=need*confidence*r.quality*(1+outcome)/(1+distance/180)
   if(value>.034&&(!best||value>best.value))
    best={...position,kind:r.kind,at:r.at,distance,vertical,confidence,value}
  }
  return best
 }
 function guide(c,route,inputs,targets,contacts){
  const {front,side,vertical:z,distance:dist}=route
  const {confidence}=route
  const strength=(.2+.42*confidence)*(1-dist/330)
  const cos=Math.cos(c.a),sin=Math.sin(c.a)
  const t={x:front*cos-side*sin,y:front*sin+side*cos,z,d:dist*dist,dist,
   side:side/dist,front:front/dist,strength,weight:1,cue:true,route:true}
  inputs[0]=strength*(1-t.side)/2
  inputs[1]=strength*Math.max(0,t.front)
  inputs[2]=strength*(1+t.side)/2
  targets.push(t)
  if(contacts)contacts.push({...t,food:true})
 }
 function remember(m,at,kind,pressure,view,quality){
  const i=m.records.findIndex(r=>r.kind===kind&&Math.hypot(r.front,r.side,150*(pressure-r.pressure))<34)
  const previous=i>=0?m.records.splice(i,1)[0]:null
  m.records.unshift({kind,at,pressure,quality,front:0,side:0,uncertainty:0,
   anchors:view.slice(0,2).map(v=>({...v}))})
  if(m.records.length>limit)m.records.pop()
  return previous
 }
 // Each new trace gets a private association to a place, independent
 // of the current basin. Repeated meals share a local estimate.
 function meal(c,at,pressure,view,quality){
  const m=c.places,prior=remember(m,at,'meal',pressure,view,quality)
  const place=m.records[0]
  place.link=prior?.link??at
  place.outcome=prior?.outcome??0
  place.credit=prior?.credit??0
  const trace=c.palate.traces.at(-1)
  if(trace?.age===0)trace.place=place.link
 }
 // The palate assigns credit by remembered timing. Never consult the
 // physical packet, the animal's position or a food source identifier.
 function digest(m,trace,share,signal){
  if(m.cells&&trace.cell!=null&&share>0){
   const w=m.cells.w
   if(w.food[trace.cell]>.14)w.taste[trace.cell]+=.75*share*(signal-w.taste[trace.cell])
   return
  }
  if(trace.place==null||!(share>0))return
  const match=r=>r.link===trace.place&&r.kind==='meal'
  let record=m.records.find(match)
  if(!record&&m.offshore)for(const bank of Object.values(m.offshore)){
   record=bank.find(match)
   if(record)break
  }
  if(!record)return
  record.outcome+=.75*share*(signal-record.outcome)
  record.credit+=share
 }
 // Apply a coarse vestibular turn, and displacement through the water
 // measured from the body. Currents relative to the seabed are unobserved.
 function integrate(m,yaw,forward,lateral){
  const a=Math.round(yaw*128)/128,u=Math.cos(a),v=Math.sin(a)
  const x=Math.round(forward*4)/4,y=Math.round(lateral*4)/4
  function rotate(o){
   const f=o.front
   o.front=f*u+o.side*v;o.side=o.side*u-f*v
  }
  for(const r of m.records){
   rotate(r)
   r.front-=x;r.side-=y
   r.uncertainty+=.17+.035*Math.abs(x)
   for(const anchor of r.anchors)rotate(anchor)

  }
 }
 // Check a remembered direction through the same pre-movement sight
 // limits as food. A full mouth can suppress the entire food observation.
 function inspect(p,c,a,blocked){
  const u=Math.cos(c.a),v=Math.sin(c.a)
  if(!(a.range>0))return
  function vacant(f,s,z){
   const d=f*f+s*s
   if(d+z*z>=Math.min(18,a.range)**2)return false
   const x=f*u-s*v,y=f*v+s*u
   if(p.field&&blocked(c,x,y,d,z,p.ledges,true))return false
   return !a.targets.some(t=>!t.route&&!t.cue&&(t.x-x)**2+(t.y-y)**2+(t.z-z)**2<18**2)
  }
  if(p.navigation.trail&&c.hydro?.eye){
   a.emptyCell=cells.inspect(c.places.cells,a.pressure,vacant)
   return
  }
  let empty=0
  for(const [i,r] of c.places.records.entries()){
   if(r.kind!=='meal'||p.t-r.at<=55)continue
   const {front:f,side:s}=locate(r,a.view,p.navigation.mode==='landmarks')
   if(vacant(f,s,150*(r.pressure-a.pressure)))empty|=1<<i
  }
  if(empty)a.emptyPlaces=empty
 }
 function update(p,c,a,heading){
  const m=c.places,b=c.body,sys=p.navigation
  if(!p.memory||!p.routes){
   m.records.length=0;m.relief=false;delete m.cells;delete m.away;delete m.offshore
   return
  }
  const awake=!c.temporal.asleep,learning=awake&&p.reinforce&&!p.frozen
  if(awake&&a.route){
   sys.guided++
   if(a.route.kind==='meal')sys.meals++
   else sys.relief++
  }
  if(sys.trail&&c.hydro?.eye){
   m.records.length=0
   if(a.strideCue&&p.reinforce&&!p.frozen)cells.learn(p,c,a)
   return
  }
  for(let i=m.records.length-1;i>=0;i--){
   const r=m.records[i]
   if(p.t-r.at>life){m.records.splice(i,1);continue}
   const fix=locate(r,a.view,awake&&sys.mode==='landmarks')
   if(fix.fixed){
    r.front=fix.front;r.side=fix.side
    r.uncertainty=Math.max(2,r.uncertainty*(1-fix.gain))
    if(fix.shift>=1){m.corrections++;sys.corrections++}
   }
   const distance=Math.hypot(r.front,r.side,150*(r.pressure-a.pressure))
   if(learning&&distance<18&&p.t-r.at>55){
    // A fruitless visit weakens an old association.
    if(r.kind==='meal'&&(!(a.emptyPlaces&(1<<i))||a.intake>0))continue
    if(r.kind==='meal'||r.kind==='relief'&&a.breath>.5)r.quality*=.93
    if(r.quality<.14)m.records.splice(i,1)
   }
  }
  if(learning){
   if(a.breath>.6)m.relief=true
   if(m.relief&&a.breath<.25&&a.ache<.1){
    remember(m,p.t,'relief',a.pressure,a.view,1)
    m.relief=false;sys.stored++
   }
   if(a.intake>=16){
    if(sys.outcomes&&a.swallowed)meal(c,p.t,a.pressure,a.view,clamp(a.intake/32))
    else remember(m,p.t,'meal',a.pressure,a.view,clamp(a.intake/32))
    sys.stored++
   }
  }
  const cos=Math.cos(c.a),sin=Math.sin(c.a)
  const yaw=Math.atan2(Math.sin(c.a-heading),Math.cos(c.a-heading))
  const eye=c.hydro?.eye
  const forward=eye?.forward??(b.vx*cos+b.vy*sin),lateral=eye?.side??(b.vy*cos-b.vx*sin)
  integrate(m,yaw,forward,lateral)
  // The mouths have matching orientation and offsets. Keep dead reckoning
  // on both sides, but compare landmarks only with memories on this side.
  if(m.away?.length){
   while(m.away.length&&p.t-m.away.at(-1).at>life)m.away.pop()
   integrate({records:m.away},yaw,forward,lateral)
  }
  if(m.offshore)for(const records of Object.values(m.offshore)){
   while(records.length&&p.t-records.at(-1).at>life)records.pop()
   integrate({records},yaw,forward,lateral)
  }
  m.travel+=eye?Math.hypot(forward,lateral):Math.hypot(b.vx,b.vy)
 }
 return {cells,limit,life,enable,hatch,locate,recall,guide,remember,meal,digest,integrate,inspect,update}
})()
if(typeof module!=='undefined')module.exports=Places
