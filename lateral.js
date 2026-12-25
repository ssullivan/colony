'use strict'

// A short-range pressure receptor with two adaptive inhibitory synapses.
// World geometry ends at deliver(). The controller sees a local vibration
// and its body-relative direction, with no sender or danger labels.
const Lateral=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const modes={adaptive:'Learn each rhythm',shared:'Learn one response',fixed:'Fixed reflex'}
 const clip=x=>Math.min(1,Math.max(0,x))
 const round=x=>Math.round(16*x)/16
 const wrap=(x,d)=>x-d*Math.round(x/d)
 const blank=()=>({strength:0,age:0})
 function hatch(p,c,parent){
  let seed=Math.imul(c.id^p.lateral.seed,0x9e3779b1)>>>0
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const genes=Array.from({length:3},(_,i)=>parent?.lateral?
   clip(parent.lateral.genes[i]+.14*(rand()-rand())):rand())
  c.lateral={genes,filters:[blank(),blank()],pulse:null,skin:0,next:0,kick:0,effort:0,
   felt:0,flinches:0,muted:0,paired:0,last:null}
 }
 function enable(w,mode='adaptive'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown pressure response')
  for(const p of w.basins){
   if(!p.pursuit||!p.social||!p.pain)throw Error('Requires a Combined sea')
   if(p.lateral){
    if(p.lateral.mode!==mode)for(const c of p.cells)c.lateral.filters=[blank(),blank()]
    p.lateral.mode=mode
    continue
   }
   let seed=0x97f34a01
   for(const ch of p.seed)seed=Math.imul(seed^ch.charCodeAt(0),16777619)
   p.lateral={mode,seed,since:p.t}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function traits(c){
  const [threshold,rate,time]=c.lateral.genes
  return {threshold:.32+.54*threshold,rate:.38+.38*rate,half:65+260*time}
 }
 function level(m,band,age,half){
  const f=m.filters[band]
  return f.strength*2**(-(age-f.age)/half)
 }
 // Compact, rapidly moving objects excite the fast receptor. A broad
 // tail stroke favors the slow one. Only the strongest pulse survives.
 function deliver(p,o,width,power){
  const range=42+width
  for(const c of p.cells){
   if(c===o||c.hunter||!c.age)continue
   const dx=wrap(o.x-c.x,lakeWidth),dy=wrap(o.y-c.y,720),dz=o.z-c.z
   const d2=dx*dx+dy*dy+dz*dz
   if(d2>=range*range||!d2)continue
   const d=Math.sqrt(d2),amp=round(clip(power*(1-d/range)))
   if(!amp||amp<=(c.lateral.pulse?.amp??0)||H.blocked(c,dx,dy,dx*dx+dy*dy,dz,p.ledges))continue
   const u=Math.cos(c.a),v=Math.sin(c.a),f=u*dx+v*dy,cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
   c.lateral.pulse={amp,band:Number(power/width>.135),front:round((f*cp+dz*sp)/d),
    side:round((dy*u-dx*v)/d),down:round((dz*cp-f*sp)/d)}
  }
 }
 // At the end of each stroke collect sources in the same physical frame.
 function finish(p,actions){
  for(const c of p.cells){
   const a=actions.get(c),m=c.lateral
   if(!a)continue
   if(a.rest){m.effort=0;continue}
   const force=Math.abs(a.thrust)*(a.stride??1)
   if(c.age>=m.kick&&force>.73&&force-m.effort>.17){
    m.kick=c.age+10
    const width=(c.hunter?17:9)*(1+.24*c.g[0])
    deliver(p,c,width,Math.min(1.65,.066*width*force))
   }
   m.effort=force
  }
  if(p.anemones)for(const o of p.anemones.beds)if(o.shut===p.t+120||o.fold===p.t)deliver(p,o,5,1)
 }
 function read(p,c,nerves){
  const m=c.lateral,r=m.pulse
  if(!r||c.hunter)return null
  const g=traits(c),mode=p.lateral.mode,index=mode==='shared'?0:r.band
  const inhibition=p.memory&&mode!=='fixed'?level(m,index,c.age,g.half):0
  const signal=r.amp*(1-.88*inhibition)
  // Reuse the inherited directional skin projections, without changing
  // the pain map or treating pressure as an injury.
  const channels=[r.front,-r.front,-r.side,r.side,-r.down,r.down]
  for(let i=0;i<24;i++)nerves[i]+=.58*signal*Math.max(0,channels[i%6])*c.pain.wires[i]
  return {...r,index,signal,inhibition,threshold:g.threshold}
 }
 function reflex(p,c,a,r){
  if(!r||a.integration.next.asleep||a.rest||a.evade||a.alarm||a.relay||a.surfacing||
   a.integration.sky.hazard||a.contact?.ascent||a.withdraw||a.face?.near||c.age<c.lateral.next)return
  a.vibration=r
  if(r.signal<r.threshold)return
  a.turn=-Math.tanh(3*r.side)
  a.dive=-Math.tanh(2*r.down)
  a.thrust=r.front>.55?-.82:1
  a.startled=true
  a.behavior='Startled by a ripple'
  delete a.policy;delete a.choice;delete a.pursuit
 }
 const skin=c=>Math.max(...c.pain.levels.slice(0,6))
 function commit(p,c,a){
  const m=c.lateral,r=m.pulse
  m.pulse=null
  if(c.hunter)return
  const now=skin(c),hurt=p.pain.mode==='local'&&now-m.skin>.15
  m.skin=now
  if(!p.memory&&m.filters.some(f=>f.strength))m.filters=[blank(),blank()]
  if(!r||a.integration.next.asleep)return
  m.felt++
  if(hurt)m.paired++
  if(a.startled){m.flinches++;m.next=c.age+10}
  const muted=!!a.vibration&&r.amp>=a.vibration.threshold&&a.vibration.signal<a.vibration.threshold
  if(muted)m.muted++
  m.last={...r,age:c.age,hurt,muted,flinch:!!a.startled}
  if(!p.memory||!p.reinforce||p.frozen||p.pain.mode!=='local'||p.lateral.mode==='fixed')return
  const i=p.lateral.mode==='shared'?0:r.band,g=traits(c)
  const prior=level(m,i,c.age,g.half)
  m.filters[i]={strength:hurt?prior*.1:prior+g.rate*r.amp*(1-prior),age:c.age}
 }
 return {modes,hatch,enable,traits,level,deliver,finish,read,reflex,commit}
})()
if(typeof module!=='undefined')module.exports=Lateral
