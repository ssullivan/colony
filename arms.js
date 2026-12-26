'use strict'

// A separate stream keeps inspection and rendering out of inheritance and combat.
const Arms=(()=>{
 const rivals=typeof module==='undefined'?Rivals:require('./rivals')
 const hunterLearning=typeof module==='undefined'?Hunt:require('./hunter-learning')
 const livingReef=typeof module==='undefined'?LivingReef:require('./living-reef')
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const body=typeof module==='undefined'?(typeof Body==='undefined'?null:Body):require('./body')
 const reef=typeof module==='undefined'?Habitat:require('./habitat.js')
 const names=['Pursuer','Ambusher','Angler','Interceptor']
 const clamp=v=>Math.max(0,Math.min(1,v))
 const wrap=(v,w)=>v>w/2?v-w:v< -w/2?v+w:v
 function draw(p){
  const r=p.race
  r.state=(Math.imul(r.state,1664525)+1013904223)>>>0
  return r.state/4294967296
 }
 function inherit(p,c,parent,style){
  const old=parent?.arms,n=p.hunting>=107?4:3
  const gene=k=>old?clamp(old[k]+.18*(draw(p)-draw(p))):.08+.84*draw(p)
  // Carry the unused alleles through role changes as well.
  c.arms={style:old?(draw(p)<.055?(old.style+1+Math.floor(draw(p)*(n-1)))%n:old.style):style,
   power:gene('power'),pattern:gene('pattern'),spines:gene('spines'),school:gene('school')}
 }
 function init(p,place=false){
  if(!p.column||!p.predation||p.race)return
  p.race={state:(p.state^0xd835791b)>>>0,since:p.t,kills:[0,0,0],blocks:0,alarms:0,recruits:0}
  let n=0
  for(const c of p.cells){
   const style=c.hunter?n++%3:Math.floor(draw(p)*3)
   inherit(p,c,null,style)
   if(c.hunter)c.originalHunter=true
   if(place&&c.hunter&&style){
    c.z=style===1?125:145
    if(style===1){
     const [x,y,r]=reef.rocks[n===2?0:3]
     c.x=x+r+17;c.y=y
    }
    reef.relocate(c,7)
   }
  }
 }
 function stats(p){
  const counts=p.hunting>=107?[0,0,0,0]:[0,0,0],avg={school:0,pattern:0,spines:0,power:0}
  let h=0
  for(const c of p.cells){
   const g=c.arms
   if(c.hunter){h++;counts[g.style]++;avg.power+=g.power}
   else{avg.school+=g.school;avg.pattern+=g.pattern;avg.spines+=g.spines}
  }
  for(const k in avg){
   const n=k==='power'?h:p.cells.length-h
   avg[k]=n?avg[k]/n:null
  }
  return {counts,...avg}
 }
 function cover(c){
  return c.z>=115&&reef.rocks.some(([x,y,r])=>(c.x-x)**2+(c.y-y)**2<(r+35)**2)
 }
 function deep(c){return c.body?c.body.pressure>=body.pressure(104):c.z>=104}
 function rested(c){return c.body?c.body.distress<.34:c.air>.28}
 function offset(c,z){return c.body?180*(body.pressure(z)-c.body.pressure):z-c.z}
 function lit(c){
  if(c.plasticMind?.unified)return !!(c.hunter&&c.arms?.style===2&&c.patient?.glow)
  return c.hunter&&c.arms?.style===2&&(!c.patient||c.patient.glow)&&(c.patient?.power!=null||deep(c))&&rested(c)&&!c.surfacing&&!c.digest
 }
 function visible(c,o,d,range){
  if(d<=16**2)return true
  if(!o.hunter)return d<(range*(1-.48*o.arms.pattern+.18*(o.morph100?.flash||0)))**2
  if(c.hunter)return true
  if(lit(o)||o.arms.style===1&&(o.canopy86||cover(o)))return d<(38-18*o.arms.power)**2
  return true
 }
 // Blend a reflex with the controller's steering. All vectors are relative,
 // including across a seam. No random draws or writes to the animal here.
 function steer(c,a,x,y,z,weight,thrust){
  const angle=Math.atan2(y,x)-c.a
  const turn=Math.max(-1,Math.min(1,wrap(angle,2*Math.PI)*1.8))
  a.turn+=weight*(turn-a.turn)
  a.thrust+=weight*(thrust-a.thrust)
  a.dive+=weight*(Math.tanh(z/12)-a.dive)
 }
 function hunt(p,c,a){
  const {style,power}=c.arms
  a.cost=.012*power
  if(style&&(c.body?(c.surfacing?c.body.breath>.28||c.body.distress>.08:!rested(c)):c.air<(c.surfacing ? .66:.28))){
   a.surfacing=true;a.dive=-.92;a.behavior='Surfacing'
   return
  }
  if(p.rivals&&rivals.plan(p,c,a,a.range,reef)){
   rivals.steer(c,a,steer)
   return
  }
  if(c.digest){a.behavior=c.recovering>p.t?'Recovering':'Digesting';a.rest=true;return}
  if(p.hunt90&&hunterLearning.plan(p,c,a,!!c.canopy86||cover(c),steer,deep(c)))return
  const target=p.hunt90&&p.hunt90.mode!=='off'&&a.route?null:a.targets[0]
  if(p.life100&&target?.prey100<2){
   // Close enough for a burst, the learned tactics above have priority.
   // Further out, the chosen small silhouette drives the approach fins.
   a.behavior=target.prey100?'Tracking mysid':'Tracking copepod'
   steer(c,a,target.x,target.y,target.z,.88,.93)
   a.cost+=.009
  }else if(target&&(style===0||style===3||target.dist<55)){
   a.behavior=style?'Striking':'Pursuing'
   steer(c,a,target.x,target.y,target.z,.38+.45*power,1)
   a.stride=1+power*(style ? .85:.48)
   a.cost+=.032*power
  }else if(style===1&&(c.body?rested(c):c.air>.32)){
   const canopy=p.reef86&&livingReef.cover(p,c,a.range)
   if(canopy&&canopy.d<39**2){
    a.behavior='In reef cover';a.thrust*=.09;a.dive*=.15;a.rest=true
   }else if(canopy){
    a.behavior='Approaching reef'
    steer(c,a,canopy.x,canopy.y,canopy.z,.72,.84)
   }else if(cover(c)){
    a.behavior='In cover';a.thrust*=.09;a.dive*=.15;a.rest=true
   }else{
    let best=Infinity,dx,dy
    for(const [x,y] of reef.rocks){
     const u=wrap(x-c.x,lakeWidth),v=wrap(y-c.y,720),d=u*u+v*v
     if(d<best){best=d;dx=u;dy=v}
    }
    a.behavior='Seeking cover'
    if(!p.navigation||best<a.range*a.range)steer(c,a,dx,dy,offset(c,124),.72,.84)
    else a.behavior='Searching'
   }
  }else if(style===2&&rested(c)){
   a.behavior=c.patient?'Descending':lit(c)?'Luring':'Descending'
   a.dive+=.82*(Math.tanh(offset(c,119)/14)-a.dive)
   a.thrust*=.28
   if(!c.patient&&lit(c)){a.cost+=.018;a.rest=true}
  }else a.behavior='Searching'
 }
 function graze(p,c,a,danger){
  const g=c.arms
  a.stride=1-.15*g.spines
  a.cost=.008*g.pattern+.009*g.spines
  const flee=danger?.[0]?.dist<72
  if(flee){
   const t=danger[0]
   a.behavior='Fleeing'
   a.alarm={x:-t.x,y:-t.y,z:-t.z}
   steer(c,a,-t.x,-t.y,-t.z,.46,1)
   return
  }
  let peers=0,x=0,y=0,z=0,alarm,lure,best=Infinity
  for(const o of p.cells){
   if(o===c||o.hunter&&!lit(o))continue
   const u=wrap(o.x-c.x,lakeWidth),v=wrap(o.y-c.y,720),w=o.z-c.z
   const d=u*u+v*v+w*w
   if(d>(o.hunter?(88+72*o.arms.power)**2*(o.patient?.power??1):80**2)||reef.blocked(c,u,v,u*u+v*v,w,p.ledges))continue
   if(o.hunter){
    if(d<best&&d>16**2){lure={u,v,w};best=d}
    continue
   }
   // Alignment, attraction and close-range separation.
   const k=d<24**2?-2:1
   x+=k*u+25*Math.cos(o.a);y+=k*v+25*Math.sin(o.a);z+=k*w+10*o.vz
   peers++
   if(o.alarm)alarm=o.alarm
  }
  if(alarm&&p.evade!==false&&g.school>.2){
   a.relay=true;a.behavior='Following alarm'
   steer(c,a,alarm.x,alarm.y,alarm.z,g.school,1)
  }else if(lure&&a.meal<0&&!(a.targets[0]?.dist<35)){
   a.behavior='Drawn to light'
   steer(c,a,lure.u,lure.v,lure.w,.85-.4*g.school,.95)
  }else if(peers){
   a.behavior='Schooling'
   steer(c,a,x,y,z/peers,.48*g.school,.74)
  }else a.behavior='Foraging'
 }
 function act(p,c,a,danger){
  if(c.hunter)hunt(p,c,a)
  else graze(p,c,a,danger)
 }
 function defend(p,h,c){
  if(draw(p)>=.72*c.arms.spines*(1-.62*h.arms.power))return false
  h.digest=28;h.recovering=p.t+29
  c.flare=p.t+28
  p.race.blocks++
  return true
 }
 return {names,init,stats,inherit,lit,visible,act,defend}
})()
if(typeof module!=='undefined')module.exports=Arms
