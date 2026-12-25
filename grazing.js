'use strict'
// Reef film. Geometry, force and organic reserves stay in the environment.
// Each swimmer fits its own motor-to-touch gain on a recent command trace.
const Grazing=(()=>{
 const W=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const G=typeof module==='undefined'?Pursuit:require('./pursuit')
 const S=typeof module==='undefined'?Sea:require('./sea')
 const F=typeof module==='undefined'?FoodWeb:require('./food-web')
 const practice=typeof module==='undefined'?Practice:require('./practice')
 const closing=typeof module==='undefined'?Closing:require('./closing')
 const memory=typeof module==='undefined'?ReefMemory:require('./reef-memory')
 const watches=mode=>mode==='closing'||mode==='recall'
 const trained=mode=>mode==='practice'||watches(mode)
 const modes={recall:'Remember the patch',closing:'Watch the reef',practice:'Learn while swimming',learn:'Learn from touch',slow:'Fixed gentle stroke',direct:'Direct approach',off:'No reef grazing'}
 const energy=12,limit=1.05,prior=.43,goal=.255
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
 const wrap=(x,w)=>x-w*Math.round(x/w)
 function hatch(c){
  c.graze={gain:prior,effort:0,lessons:0,approaches:0,bites:0,scattered:0,last:null}
 }
 function layout(sys){
  const beds=[]
  for(const [j,[x,y,z,a,b,h]] of sys.relief.forms.entries()){
   // Irregular bands on the actual submerged faces. Leave the two
   // poles clear. The luminous tips sit just outside the collision mesh.
   for(let i=0;i<10;i++){
    const t=i*2.4+j*1.3,q=.28+.58*((i*7+j)%10)/9,l=Math.sqrt(1-q*q)
    const o={x:x+(a+2)*l*Math.cos(t),y:y+(b+2)*l*Math.sin(t),
     z:z+(z?-1:1)*(h+2)*q,face:j,next:0}
    if(o.x<5||o.x>=W-5||o.y<5||o.y>715||!H.clear(o,12)||H.ledges.resolve(sys,{...o},1))continue
    if(!beds.some(v=>Math.hypot(o.x-v.x,o.y-v.y,o.z-v.z)<24))beds.push(o)
   }
  }
  return beds
 }
 function enable(w,mode='learn'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown reef grazing policy')
  for(const p of w.basins){
   if(!p.ledges?.relief||!p.hydro?.touch||!p.web||!p.pain)throw Error('Grazing requires reefs, skin and algae')
   if(!p.film){
    p.film={mode,beds:layout(p.ledges),bites:0,scattered:0,lessons:0,since:p.t}
    for(const c of p.cells)hatch(c)
   }
   p.film.mode=mode
  }
  return w
 }
 const ripe=(p,o)=>o.next<=p.t&&p.sea.algae[S.index(o)]>=energy/F.unit
 function see(p,c,range){
  let d2=range**2,best
  for(const o of p.film.beds){
   const dx=wrap(o.x-c.x,W)
   if(dx*dx>=d2)continue
   const dy=wrap(o.y-c.y,720),dz=o.z-c.z,d=dx*dx+dy*dy,r=d+dz*dz
   if(r>=d2||!ripe(p,o))continue
   const u=Math.cos(c.a),v=Math.sin(c.a),front=dx*u+dy*v
   if(front<=0||H.blocked(c,dx,dy,d,dz,p.ledges))continue
   d2=r
   best=G.view({front,side:dy*u-dx*v,z:dz,dist:Math.sqrt(r)})
  }
  return best
 }
 // Invert the forward prediction to aim for a light brush. The brain
 // has no speed, mass, contact normal, energy reserve or breakage label.
 function command(gain){return clamp(goal/gain,.11,.88)}
 // Ordinary swimming supplies a prior until the first direct lesson.
 function driveFor(m,mode,recall){
  if(mode==='direct')return 1
  if(mode==='slow')return practice.cold
  if(trained(mode)&&(!recall||!m.last))return practice.command(recall?m.cruise:null)
  return command(recall?m.gain:prior)
 }
 function observe(p,c,a){
  const m=c.graze
  if(c.hunter||m.last||p.frozen||!p.memory||!p.reinforce||!p.forecast)return
  const {flow,touch}=c.hydro
  const clear=!a.grazing&&!a.rest&&!a.integration?.next.asleep&&c.nest?.load==null&&
   !touch.raw.some(v=>v>.08)&&Math.abs(flow[1])<.4&&Math.abs(flow[2])<.4
  practice.stroke(m.cruise??=practice.initial(),a.thrust,flow[0],clear)
 }
 function plan(p,c,a){
  const mode=p.film.mode
  if(mode==='off'||c.hunter||a.meal>=0||a.rest||a.evade||a.alarm||a.victim||a.relay||a.surfacing||
     a.contact?.ascent||a.integration.sky.hazard||a.integration.next.asleep||a.withdraw||
     c.body.breath>.3||c.body.distress>.12||c.body.hunger<.09||c.nest?.load!=null||c.rim.back)return
  let range=Math.min(88,a.range)
  if(a.polyp)range=Math.min(range,a.polyp.range)
  for(const o of a.targets)if(!o.route&&!o.cue)range=Math.min(range,o.dist)
  const view=see(p,c,range)
  const recall=p.memory&&p.forecast
  if(mode==='recall'&&recall){
   // A closer meal can censor the view. That is no evidence of absence.
   if(!view&&(a.polyp||a.route||a.targets.some(o=>!o.cue&&!o.route)))return
   const decision=memory.look(c.graze.recall,view,Math.min(88,a.range))
   if(decision)a.patch=decision
   if(decision?.search){
    Object.assign(a,memory.orient(decision.search,c.yawRate))
    a.behavior='Looking back for algae'
    delete a.choice;delete a.policy;delete a.pursuit;delete a.orient
    delete a.inquiry;delete a.feeding
    return
   }
  }
  if(!view)return
  const motor=G.motor(view,c.yawRate,c.body.change)
  const base=driveFor(c.graze,mode,recall)
  const track=watches(mode)&&recall?closing.track(c.graze.track,view,c.hydro.flow[0]):null
  const drive=track?closing.command(base,track.drift):base
  // Even a very close target needs forward effort to make contact.
  if(view.range<=28)motor.thrust=drive*Math.max(.12,Math.cos(view.bearing))
  a.grazing={view,drive,before:c.pain.levels[0]}
  if(watches(mode))Object.assign(a.grazing,{track,base})
  Object.assign(a,motor)
  a.behavior='Grazing on the reef'
  delete a.choice;delete a.policy;delete a.pursuit;delete a.orient
  delete a.polyp;delete a.inquiry;delete a.feeding
 }
 function remember(p,c,a,hit){
  const m=c.graze
  if(c.hunter||!p.memory){delete m.recall;return}
  if(!m.recall&&!a.patch)return
  const r=m.recall??=memory.initial()
  if(!p.forecast||hit||a.rest||a.integration?.next.asleep||c.nest?.load!=null){r.file=null;return}
  memory.stroke(r,a.patch,c.hydro.flow,c.yawRate,c.pitch,c.roll||0,p.reinforce&&!p.frozen)
 }
 function learn(m,pressure,pain,age){
  if(m.effort<.1||pressure<.08)return false
  const target=.38*pressure+.62*pain
  const predicted=m.effort*m.gain
  const old=m.gain
  m.gain=clamp(old+.88*(target-predicted)*m.effort/(.018+m.effort**2),.16,2)
  m.lessons++
  m.last={age,pressure,pain,effort:m.effort,predicted,target,old}
  return true
 }
 // Called inside the physical stroke immediately after collision resolution.
 // The actuator trace uses what survived safety overrides and motor limits.
 function commit(p,c,a,v,hit){
  const m=c.graze,sys=p.film
  if(c.hunter||sys.mode==='off')return
  if(!p.memory){m.gain=prior;m.effort=0;m.last=null;delete m.cruise}
  if(a.grazing)m.approaches++
  if(watches(sys.mode)){
   m.track=a.grazing?.track??null
   if(m.track&&m.track.history.length>=9&&m.track.range<=28){
    m.readings=(m.readings||0)+1
    if(Math.abs(a.grazing.drive-a.grazing.base)>.01)m.adjusted=(m.adjusted||0)+1
    m.latest={age:c.age,drift:m.track.drift,base:a.grazing.base,drive:a.grazing.drive}
   }
   if(hit||a.rest||a.withdraw||a.integration?.next.asleep)m.track=null
  }
  if(trained(sys.mode)&&a.grazing&&!m.last&&!p.frozen&&p.memory&&p.forecast&&p.reinforce)
   m.gain=goal/(a.grazing.base??a.grazing.drive)
  m.effort+=.3*(Math.max(0,a.thrust)-m.effort)
  // A new snout pulse is sufficient to teach. The learner never sees
  // the surface test, speed, or fate of the algae below.
  const nose=c.hydro.touch
  if(a.grazing&&p.memory&&p.reinforce&&p.forecast&&!p.frozen&&p.pain.mode==='local'&&
     !a.integration?.next.asleep&&nose.signal[0]<.08&&
     learn(m,Math.round(64*nose.raw[0])/64,Math.max(0,c.pain.levels[0]-a.grazing.before),c.age))sys.lessons++
  if(!hit||a.integration?.next.asleep||a.rest||c.nest?.load!=null)return
  const cp=Math.cos(c.pitch)
  for(const [j,[x,y,z,b,d,h]] of p.ledges.relief.forms.entries()){
   const u=(x-c.x)/(b+7),w=(y-c.y)/(d+7),k=(z-c.z)/(h+7)
   if(Math.abs(u*u+w*w+k*k-1)>.0001)continue
   const nx=u/(b+7),ny=w/(d+7),nz=k/(h+7),len=Math.hypot(nx,ny,nz)
   const front=((nx*Math.cos(c.a)+ny*Math.sin(c.a))*cp+nz*Math.sin(c.pitch))/len
   if(front<.6)continue
   const speed=(nx*v.x+ny*v.y+nz*v.z)/len
   let nearest=16**2,bed
   for(const o of sys.beds){
    if(o.face!==j||!ripe(p,o))continue
    const dist=(o.x-c.x)**2+(o.y-c.y)**2+(o.z-c.z)**2
    if(dist<nearest){nearest=dist;bed=o}
   }
   if(!bed||!F.pay(p,bed,energy))return
   bed.next=p.t+160
   if(speed>limit){
    F.debris(p,bed,energy,'waste')
    sys.scattered++;m.scattered++
   }else{
    c.e+=energy;c.intakeWeb+=energy
    sys.bites++;m.bites++
   }
   return
  }
 }
 return {memory,remember,watches,closing,trained,driveFor,observe,practice,modes,energy,limit,prior,goal,hatch,layout,enable,ripe,see,command,plan,learn,commit}
})()
if(typeof module!=='undefined')module.exports=Grazing
