'use strict'

// v100. Inherited appearance, a display neuron and a plastic food readout.
// An animal can see a silhouette and a fin flash. Sex, birth records, edible
// mass and reproductive state are never passed to another animal's network.
const LifeHistory=(()=>{
 const browser=typeof module==='undefined'
 const H=browser?Habitat:require('./habitat'),K=browser?Kelp:require('./kelp')
 const W=browser?TankWidth:require('./tank-width')
 const loop=browser?LoopBrain:require('./loop-brain')
 const shared=browser?SharedMind:require('./shared-mind')
 const adaptive=browser?PlasticMind:require('./plastic-mind')
 const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
 const preyNames=['Copepod','Mysid','Silver','Grazer']
 const kind=o=>o.pod?(o.pod.mysid?1:0):o.silver?2:3
 const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
 function hatch(p,c,parent){
  // Independent of food draws and the mating of any other individual.
  let state=Math.imul(c.id,0x8d1abc61)^p.life100.seed
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const old=parent?.morph100
  const inherit=(key,base)=>base.map((v,i)=>clip((old?.[key][i]??v)+(old ? .06 : .23)*(rand()-rand()),-3,3))
  const female=rand()<.5
  c.morph100={female,ornament:clip((old?.ornament??rand())+.14*(rand()-rand())),
   build:clip((old?.build??rand())+.14*(rand()-rand())),
   display:inherit('display',[-.64,1.65,.46,-.65,-1.45,-.8,.42,.33]),
   preference:inherit('preference',[.12,.33,.16,.02]),
   flash:0,near:0,displays:0}
  if(c.hunter)predator(c)
  const mode=p.life100.mode
  if(['planning','oneStroke','deliberate','noReview'].includes(mode)){
   loop.hatch(c,parent,rand,'trained')
   const mind=browser?Deliberation:require('./deliberation')
   mind.hatch(c,mode)
  }else if(p.life100.depth)loop.hatch(c,parent,rand,mode)
  if(Object.hasOwn(shared.modes,mode))shared.hatch(p,c,parent)
  if(Object.hasOwn(adaptive.modes,mode))adaptive.hatch(p,c,parent)
 }
 function predator(c){
  c.diet100={w:[0,0,0,0],meals:[0,0,0,0],seen:0,updates:0}
 }
 const depths={planning:loop.limit,oneStroke:loop.limit,deliberate:loop.limit,noReview:loop.limit,choice:0,mysids:0,swarm:0,once:1,loop:2,trained:loop.limit,shuffled:loop.limit,adaptive:loop.limit,fixedGate:loop.limit,blindGate:loop.limit}
 for(const mode of Object.keys(shared.modes))depths[mode]=2
 for(const mode of Object.keys(adaptive.modes))depths[mode]=0
 function enable(p,mode){
  if(p.life100||!p.web?.shoal||!p.hunt90||!p.digestion||!p.integrated)return
  if(!Object.hasOwn(depths,mode))return
  p.life100={mode,depth:depths[mode],seed:p.sea.state^0x1ae536c7,since:p.t,seen:0,encounters:0}
  for(const c of p.cells)hatch(p,c)
  if(mode!=='choice')(browser?FoodWeb:require('./food-web')).seedMysids(p)
  if(mode==='unified'){
   const looks=browser?FoodLooks:require('./food-looks')
   if(looks.enabled)looks.enable(p)
  }
 }
 const adult=(p,c)=>clip((c.age-(p.nursery?.ripe??270)+120)/120)
 function appearance(p,c){
  const m=c.morph100
  if(!m)return
  const grown=adult(p,c),well=1-c.body.hunger
  const tint=grown*clip(.06+.43*m.ornament+(m.female?0:.28)+.27*m.flash-.14*(1-well))
  const belly=grown*(.17*m.build+(m.female ? .10*well:0)+(c.due ? .08:0))
  const scale=c.hunter?1+grown*(.07*m.build+(m.female ? .05:0)-.04):1
  return {tint,belly,scale,flash:m.flash}
 }
 function scene(p,c,range,nerves){
  const m=c.morph100
  if(!m||adult(p,c)===0)return
  let contrast=0,shape=0,near=0,compatible=false
  for(const o of p.cells){
   if(o===c||!!o.hunter!==!!c.hunter||!o.morph100)continue
   let x=o.x-c.x,y=o.y-c.y
   if(!p.ledges?.ocean){x-=W*Math.round(x/W);y-=720*Math.round(y/720)}
   const z=o.z-c.z,d=x*x+y*y+z*z
   if(d>range*range||H.blocked(c,x,y,x*x+y*y,z,p.ledges))continue
   const signal=(1-Math.sqrt(d)/range)*(1-.6*K.density(p,o))
   // Observer-only count. It has no connection to the readout below.
   if(d<60**2&&adult(p,o)===1&&adult(p,c)===1&&m.female!==o.morph100.female)compatible=true
   if(signal<=near)continue
   const look=appearance(p,o)
   near=signal
   contrast=Math.round(12*signal*look.tint*(c.hydro?.skin?.contrast??.6))/12
   shape=Math.round(24*signal*look.belly)/6
  }
  nerves[10]+=.44*contrast;nerves[16]+=.39*shape
  return {near,contrast,shape,compatible}
 }
 function commit(p,c,a){
  const m=c.morph100
  if(!m)return
  if(a.actuators){
   m.flash=a.rest?0:Math.max(0,a.actuators.display)
   if(c.patient)c.patient.glow=!a.rest&&a.actuators.lure>0
   c.e-=.012*m.flash
   if(c.patient?.glow&&c.arms.style===2)c.e-=.01
   return
  }
  loop.commit(p,c,a)
  const s=a.scene100
  const x=s?[1,s.near,s.contrast,c.body.hunger,+!!a.evade,c.body.distress,s.shape,a.hidden[1]]:null
  const level=x&&!a.integration.next.asleep?adult(p,c)*clip(Math.tanh(dot(m.display,x))):0
  m.flash=.76*m.flash+.24*level
  if(m.flash>.12)m.displays++
  if(s?.compatible){m.near++;p.life100.encounters++}
  // Display costs are charged after the energy snapshot, along with fins.
  c.e-=.012*m.flash
  const diet=c.diet100
  if(diet){
   if(!p.memory)diet.w.fill(0)
   if(a.ready90&&a.sight90&&!a.integration.next.asleep){diet.seen++;p.life100.seen++}
  }
 }
 // One common competition among visible prey. No true nutrition,
 // location, IDs, expiry times or velocity enter these scores.
 function rank(p,c,targets){
  const diet=c.diet100,m=c.morph100
  const youth=clip(1-c.age/300)
  for(const q of targets){
   const k=q.prey100,learned=p.memory?diet.w[k]:0
   const bias=m.preference[k]+learned+(k<2 ? .4:-.2)*youth
   q.taste=Math.tanh(bias)
   const ambush=p.memory&&c.patient?.ambush
   q.priority=(ambush?.prey?.[k]??0)+1.25*q.taste-2.7*(1-q.strength)+.36*q.front-.35*Math.abs(q.z)/Math.max(1,q.dist)
  }
  targets.sort((a,b)=>b.priority-a.priority)
 }
 // Pair a sensation with an eligibility trace, never the hidden gut packet.
 function learn(c,r,share,signal){
  loop.learn(c.loop100,r.loopCode,signal,share)
  if(r.thinking)loop.feedback(c.loop100.gate,r.thinking,signal,share)
  if(r.prey100==null||!c.diet100)return
  const m=c.diet100,k=r.prey100
  m.w[k]+=.38*share*(signal-m.w[k])
  m.updates++
 }
 return {loop,enable,hatch,predator,adult,appearance,scene,commit,rank,kind,preyNames,learn}
})()
if(typeof module!=='undefined')module.exports=LifeHistory
