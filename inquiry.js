'use strict'

// A private, short-lived question. A second open colony of the same
// pigment can test a sighting while the first one is still closed.
const Inquiry=(()=>{
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 const modes={passive:'No detour',near:'Tap nearest',visit:'Visit matching color',tap:'Tap matching color'}
 const budget=45,cooldown=120,fee=1,force=1.45
 function enable(w,mode){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown investigation rule')
  for(const p of w.basins){
   const f=p.anemones?.fins
   if(f?.mode!=='local')throw Error('Enable learning by tail first')
   f.inquiry=mode
   for(const c of p.cells){
    const m=c.anemone.context.query
    if(m)m.active=null
   }
  }
 }
 function open(p,c,a){
  const mode=p.anemones.fins?.inquiry,ctx=c.anemone.context,d=ctx.dialect,m=ctx.query
  if(!mode||mode==='passive'||!d||p.frozen||!p.memory||!p.reinforce||!p.forecast||
   p.pain.mode!=='local'||c.body.hunger>.78||a.route||a.warning?.peak>=.14||
   a.hurt?.levels.some(x=>x>.1)||a.targets.some(t=>!t.cue&&!t.route&&t.dist<16))return
  const active=m?.active
  if(active&&active.until>c.age&&active.mode===mode){
   const v=d.wait[active.color]
   if(v?.age===active.observed&&Math.abs(d.by[v.tail].weight)<.6)return active
  }
  if(m&&m.next>c.age)return
  let latest
  for(let color=0;color<d.wait.length;color++){
   const v=d.wait[color]
   if(!v||c.age-v.age>=D.span||Math.abs(d.by[v.tail].weight)>=.6)continue
   if(!latest||v.age>latest.observed)latest={color,tail:v.tail,observed:v.age,mode,
    until:Math.min(v.age+D.span,c.age+budget),start:c.age}
  }
  return latest
 }
 // The same opportunity, safety limits, contact radius and time budget
 // apply to every detour. Only the nearest control ignores the pigment.
 function select(q,views){
  let matching,nearest
  for(const v of views){
   if(v.risk>.50)continue
   if(!nearest||v.range<nearest.range)nearest=v
   if(v.kind===q.color&&(!matching||v.range<matching.range))matching=v
  }
  if(!matching)return
  return q.mode==='near'?nearest:matching
 }
 function commit(c,a){
  const q=a.inquiry
  if(!q||a.startled||a.withdraw||a.maneuver!=null||a.face?.near||a.rim)return
  const ctx=c.anemone.context
  const m=ctx.query??={active:null,next:0,attempts:0,strokes:0,contacts:0,resolved:0,last:null}
  if(q.start===c.age){
   m.attempts++;m.next=c.age+cooldown
  }
  m.strokes++;m.active=q
  return q
 }
 function end(c,q,kind,pulse){
  const ctx=c.anemone.context,m=ctx.query
  if(!m?.active)return
  const v=m.active,d=ctx.dialect
  m.active=null
  if(!q||q!==v||kind!==q.target)return
  const lesson=d.wait[kind]
  const answered=kind===q.color&&lesson?.age===q.observed&&pulse!=null&&c.age+1-q.observed<=D.span
  m.contacts++
  if(answered)m.resolved++
  m.last={color:q.color,tail:q.tail,kind,mode:q.mode,age:c.age+1,answered:!!answered,pulse}
 }
 return {modes,budget,cooldown,fee,force,enable,open,select,commit,end}
})()
if(typeof module!=='undefined')module.exports=Inquiry
