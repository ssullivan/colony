'use strict'
// The only part of the planner that can see the tank is the range sensor.
// Sample the first solid at eye depth in 25 directions, in four-unit bins.
const Wayfinding=(()=>{
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const map=typeof module==='undefined'?(typeof ReefMap==='undefined'?null:ReefMap):require('./reef-map')
 const scout=typeof module==='undefined'?(typeof Scout==='undefined'?null:Scout):require('./scout')
 const sky=typeof module==='undefined'?(typeof Visibility==='undefined'?null:Visibility):require('./visibility')
 const student=mode=>sky?.enabled(mode)
 const roaming=mode=>scout?.enabled(mode)||student(mode)
 const charted=mode=>roaming(mode)||mode==='chart'||mode==='chartGap'||mode==='solid'
 const offsets=[0,-.35,.35,-.7,.7,-1.05,1.05,-1.4,1.4,-1.75,1.75]
 const clip=(x,l,h)=>Math.max(l,Math.min(h,x))
 const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
 function sense(p,c,range){
  const points=[],limit=Math.floor(Math.min(80,range)/4)
  for(let j=-12;j<=12;j++){
   const a=j*Math.PI/20,x=Math.cos(c.a+a),y=Math.sin(c.a+a)
   const blocked=r=>H.blocked(c,r*x,r*y,r*r,0,p.ledges)
   if(!blocked(4*limit))continue
   let lo=0,hi=limit
   while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(blocked(mid*4))hi=mid
    else lo=mid
   }
   points.push({front:(4*hi-2)*Math.cos(a),side:(4*hi-2)*Math.sin(a)})
  }
  return points
 }
 function body(c){
  const m=c.experience.motion,u=Math.cos(c.a),v=Math.sin(c.a),eye=c.hydro?.eye
  return {turn:clip(m.turn,.06,.45),yaw:Math.round(c.yawRate*128)/128,
   speed:clip(eye?.samples>=4?eye.response:m.speed,.65,4.5),
   driftF:eye?.body?eye.driftF:m.u*u+m.v*v,driftS:eye?.body?eye.driftS:m.v*u-m.u*v}
 }
 // Simulate a turn followed by a return towards the remembered place.
 // Use only fitted motion, the target vector and observed surface samples.
 function imagine(model,goal,points,offset,horizon,record=false){
  let f=0,s=0,a=0,yaw=model.yaw,clear=10000,turn,thrust
  const path=record?[]:null
  const bearing=Math.atan2(goal.side,goal.front)
  for(let t=0;t<horizon;t++){
   const target=t<Math.min(24,horizon)?bearing+offset:Math.atan2(goal.side-s,goal.front-f)
   const err=angle(target-a)
   const steer=clip(3.4*(err-.95*yaw),-1,1)
   const drive=clip(Math.cos(err),.16,.86)
   if(!t){turn=steer;thrust=drive}
   yaw+=.56*(model.turn*steer-yaw)
   a+=yaw
   f+=model.speed*drive*Math.cos(a)+model.driftF
   s+=model.speed*drive*Math.sin(a)+model.driftS
   for(const pt of points)clear=Math.min(clear,(pt.front-f)**2+(pt.side-s)**2)
   if(record)path.push([f,s])
   if(Math.hypot(goal.front-f,goal.side-s)<9)break
  }
  clear=Math.sqrt(clear)
  const left=Math.hypot(goal.front-f,goal.side-s)
  const cost=left+2*Math.abs(offset)+6*Math.max(0,9.8-clear)
  return {turn,thrust,offset,front:f,side:s,clear,left,cost,...(record?{path}:{})}
 }
 // Detached comparison. Take the first unobstructed bearing in order
 // of angular distance from the goal. No motion forecast or lookahead.
 function gap(model,goal,points){
  const bearing=Math.atan2(goal.side,goal.front)
  const range=Math.hypot(goal.front,goal.side)
  let offset=0,blocked=false
  for(const d of offsets){
   const u=Math.cos(bearing+d),v=Math.sin(bearing+d)
   if(!points.some(p=>{
    const ahead=p.front*u+p.side*v
    return ahead>0&&ahead<range&&Math.abs(p.side*u-p.front*v)<9.8
   })){offset=d;break}
   blocked=true
  }
  const err=angle(bearing+offset)
  const command=x=>[clip(3.4*(x-.95*model.yaw),-1,1),clip(Math.cos(x),.16,.86)]
  const [turn,thrust]=command(err),[straight,drive]=command(bearing)
  return {turn,thrust,offset,blocked,reranked:false,changed:Math.abs(turn-straight)+Math.abs(thrust-drive)>.001}
 }
 function choose(model,goal,points,mode,record=false,burden=null){
  if(mode==='gap')return gap(model,goal,points)
  const view=mode==='mirror'?points.map(q=>({...q,side:-q.side})):points
  const horizon=mode==='short'?8:40
  const direct=imagine(model,goal,view,0,horizon,record)
  let best=direct,raw=direct
  if(burden&&direct.clear<9.8)direct.feel=burden(direct.thrust)
  const options=[direct]
  if((mode!=='direct'&&direct.clear<9.8)||record)for(const offset of offsets.slice(1)){
   const trial=imagine(model,goal,view,offset,horizon,record)
   if(record)options.push(trial)
   if(direct.clear<9.8){
    if(trial.cost<raw.cost)raw=trial
    if(burden)trial.feel=burden(trial.thrust)
    if(trial.cost+30*(trial.feel??0)<best.cost+30*(best.feel??0))best=trial
   }
  }
  const selected=mode==='direct'?direct:best
  return {reranked:best!==raw,turn:selected.turn,thrust:selected.thrust,offset:selected.offset,
   changed:Math.abs(selected.turn-direct.turn)+Math.abs(selected.thrust-direct.thrust)>.001,
   blocked:direct.clear<9.8,clear:selected.clear,left:selected.left,
   ...(record?{options,selected,view}:{})}
 }
 function enable(w,mode,classroom=false){
  const release=['skin','skinFixed','skinCoast'].includes(mode)?mode:null
  const impact=release?'impact':['impact','impactBrake'].includes(mode)?mode:null
  if(impact){
   if(w.basins.some(p=>!p.hydro?.touch||!p.hydro.optic))throw Error('Impact needs touch and visual motion')
   mode='fieldFixed'
  }
  if((mode==='field'||mode==='fieldFixed')&&w.basins.some(p=>!p.hydro?.senses))throw Error('Field school needs water senses')
  if(!roaming(mode)&&!['plan','short','mirror','direct','watch','gap','chart','chartGap','chartNow','solid','solidNow'].includes(mode))throw Error('Unknown route forecast')
  for(const p of w.basins){
   if(!p.imagination||!p.ledges||!p.navigation)throw Error('Needs imagination, ledges and place memory')
   delete p.shallows
   if(release)p.release={mode:release,counts:Array(8).fill(0),felt:0,lessons:0,error:0,fixedError:0}
   else delete p.release
   if(impact)p.impact={mode:impact,counts:[0,0,0,0,0,0],completed:0,interrupted:0}
   else delete p.impact
   p.imagination.travel={mode,looks:0,blocked:0,detours:0,changes:0,reranked:0}
   if(charted(mode))Object.assign(p.imagination.travel,{recalled:0,influenced:0})
   if(roaming(mode))Object.assign(p.imagination.travel,{passive:0,blockedRecall:0,blockedChanges:0,
    starts:0,skips:0,spent:0,completed:0,improved:0,interrupted:0})
   if(student(mode))Object.assign(p.imagination.travel,{students:0,scored:0,clearings:0,trendError:0,levelError:0})
   for(const c of p.cells)if(c.imagine){delete c.imagine.skinDelta;delete c.imagine.avoid;delete c.imagine.reefMap;delete c.imagine.scout;delete c.imagine.visibility}
  }
  if(student(mode)&&!classroom){
   const school=typeof module==='undefined'?TideSchool:require('./tide-school')
   school.enroll(w,mode)
  }
  return w
 }
 function observe(p,c,a){
  if(student(p.imagination.travel.mode)&&p.routes&&!c.hunter&&Number.isFinite(a.range)){
   const skin=['field','fieldFixed'].includes(p.imagination.travel.mode)&&c.hydro?.skin
   const signals=skin&&[64*skin.light,64*skin.contrast,64*c.body.pressure]
   a.visibility=sky.predict(c.imagine.visibility,a.range,signals)
  }
  if(!roaming(p.imagination.travel.mode)||!p.routes||c.hunter||!(a.range>=16)||(c.age+c.id)%5)return
  a.scan=sense(p,c,a.range)
  a.surface=map.merge(c.imagine.reefMap,a.scan,a.range,c.body.pressure)
 }
 function plan(p,c,a,record,burden){
  const sys=p.imagination.travel,r=a.route
  if(!sys||!p.routes||!p.memory||!p.forecast||!r||r.kind!=='meal'||r.via||c.hunter||
    a.grazing||a.patch||a.rim||a.withdraw||a.alarm||a.contact?.ascent||a.hurt?.severity>.3||
    a.maneuver!=null||a.meal>=0||c.body.breath>.21||Math.abs(r.vertical)>36||
    !(c.experience?.motion.steps>=6)||!(a.range>=16))return
  const goal={front:r.front,side:r.side}
  const view=a.scan??sense(p,c,a.range),motion=body(c),active=roaming(sys.mode)
  let q
  if(charted(sys.mode)||sys.mode==='chartNow'||sys.mode==='solidNow'){
   const points=charted(sys.mode)?a.surface??map.merge(c.imagine.reefMap,view,a.range,c.body.pressure):view
   const pick=(pts,draw)=>sys.mode==='chartGap'?gap(motion,goal,pts):map.choose(motion,goal,pts,draw,active?null:burden,active||sys.mode==='solid'||sys.mode==='solidNow')
   q=pick(points,record)
   if(record)q.view=points
   if(charted(sys.mode)){
    a.surface=points
    if(points.length>view.length){
     q.recalled=true
     const now=pick(view,false)
     q.influenced=Math.abs(q.turn-now.turn)+Math.abs(q.thrust-now.thrust)>.001
    }
   }
  }else q=choose(motion,goal,view,sys.mode,record,burden)
  if(record)q.view??=view
  a.journey=q
  if(sys.mode==='watch'||p.imagination.mode==='watch')return
  if(active){
   const estimate=a.visibility&&(sys.mode==='level'?a.visibility.pooled:a.visibility.forecast)
   const memory=estimate==null?c.imagine.scout:{...c.imagine.scout,value:estimate}
   a.look=scout.decide(memory,goal,a.surface,a.range,q,motion.yaw,student(sys.mode)?'scout':sys.mode)
  }
  a.turn=a.look?.turn??q.turn;a.thrust=a.look?.thrust??q.thrust
  delete a.policy;delete a.choice
 }
 function finish(p,c,a){
  const sys=p.imagination.travel,q=a.journey
  if(!sys)return
  if(!charted(sys.mode)||!p.memory||!p.routes||!p.forecast||!p.reinforce){
   delete c.imagine.reefMap;delete c.imagine.scout;delete c.imagine.visibility
  }else{
   const old=a.surface??c.imagine.reefMap
   if(old?.length){
    const eye=c.hydro?.eye,u=Math.cos(c.a),v=Math.sin(c.a)
    const slots=map.advance(old,c.yawRate,eye?.forward??(c.body.vx*u+c.body.vy*v),eye?.side??(c.body.vy*u-c.body.vx*v))
    if(slots.length)c.imagine.reefMap=slots
    else delete c.imagine.reefMap
   }else delete c.imagine.reefMap
   if(roaming(sys.mode)){
    if(!q&&a.scan)sys.passive++
    if(q?.blocked&&q.recalled)sys.blockedRecall++
    if(q?.blocked&&q.influenced)sys.blockedChanges++
    if(student(sys.mode))sky.commit(c.imagine,a.visibility,sys,p.frozen||sys.mode==='fieldFixed')
    scout.commit(c.imagine,q&&a.look,sys,p.frozen||student(sys.mode))
   }
   if(q?.recalled)sys.recalled++
   if(q?.influenced)sys.influenced++
  }
  if(!q)return
  sys.looks++;sys.blocked+=+q.blocked;sys.detours+=+(Math.abs(q.offset)>1e-6);sys.changes+=+q.changed;sys.reranked+=+q.reranked
  c.imagine.journey={at:p.t,blocked:q.blocked,offset:q.offset,left:q.left??null,clear:q.clear??null}
 }
 return {sense,body,imagine,choose,enable,observe,plan,finish}
})()
if(typeof module!=='undefined')module.exports=Wayfinding
