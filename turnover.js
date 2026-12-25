'use strict'

// Hidden colony chemistry, retinal observations and the private learner
// are separate. Neither the tide clock nor the color key enters a learner.
const Turnover=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 const I=typeof module==='undefined'?Mirror:require('./mirror')
 const M=typeof module==='undefined'?Markings:require('./markings')
 const S=typeof module==='undefined'?Social:require('./social')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const modes={revise:'Revise after touch',witness:'Watch neighbors',shifted:'Misbound colors',...M.modes}
 const period=450
 function cycle(w,on=true){
  const seed=w.basins[0].seed
  let key=2166136261
  for(const ch of 'season/'+seed)key=Math.imul(key^ch.charCodeAt(0),16777619)
  for(const p of w.basins){
   if(!p.anemones)throw Error('Anemones required')
   const s=p.anemones
   s.season??={key:key>>>0,count:0,next:null}
   if(!on)s.season.next=null
   else s.season.next??=p.t+period+1
  }
 }
 function swap(s,t){
  const h=s.season
  h.key=(Math.imul(h.key,1664525)+1013904223)>>>0
  const safe=[0,1,2,3].filter(k=>!s.sting.includes(k))
  const i=h.key>>>31
  h.safe=s.sting[i];h.harm=safe[(h.key>>>23)&1]
  s.sting[i]=h.harm
  h.count++;h.last=t
  if(h.next!=null)h.next=t+period
 }
 function tick(p){
  const s=p.anemones
  if(s.season?.next===p.t)swap(s,p.t)
 }
 // A fast, color-specific prediction complements the slower associative
 // stores. The first lesson starts from the forecast made before contact.
 function score(context,k,base){
  const fast=context.recent?.[k]
  return fast==null?base:.9*fast+.1*base
 }
 function update(context,k,base,level,seen,next=base,gain=1){
  const state=context.recent??=[null,null,null,null]
  const prior=state[k]??base
  const rate=seen?(level>0?.68:.5)*gain:.96
  state[k]=prior+rate*(level-prior)
  const before=.9*prior+.1*base
  const after=score(context,k,next)
  const m=context.changes??={direct:0,seen:0,relaxed:0,raised:0,history:[]}
  m[seen?'seen':'direct']++
  if(before>.18&&after<=.18)m.relaxed++
  if(before<=.18&&after>.18)m.raised++
  m.history.unshift({k,seen,before,level,after})
  if(m.history.length>6)m.history.pop()
 }
 const wrap=(x,d)=>x-d*Math.round(x/d)
 function distance(a,b){
  return wrap(b.x-a.x,lakeWidth)**2+wrap(b.y-a.y,720)**2+(b.z-a.z)**2
 }
 function visible(c,o,range){
  const x=wrap(o.x-c.x,lakeWidth),y=wrap(o.y-c.y,720),z=o.z-c.z
  const flat=x*x+y*y,d=flat+z*z
  if(d>range*range)return false
  const forward=Math.cos(c.pitch)*(Math.cos(c.a)*x+Math.sin(c.a)*y)+Math.sin(c.pitch)*z
  return forward>-.5*Math.sqrt(d)
 }
 function sight(p,c,o,a){
  if(!a||a.integration.next.asleep||!visible(c,o,a.range))return false
  const x=wrap(o.x-c.x,lakeWidth),y=wrap(o.y-c.y,720)
  return !H.blocked(c,x,y,x*x+y*y,o.z-c.z,p.ledges)
 }
 // Pair a visibly closing colony with a nearby swimmer, then track its
 // posture for one stroke. Match by proximity, even when this pairs the
 // wrong swimmer. All positions come from the end of the same step.
 function finish(p,actions,N){
  const s=p.anemones
  if(!modes[s.mode]){
   if(s.tracks?.length)s.tracks=[]
   return
  }
  const mirror=s.mode==='faces'&&p.lateral&&s.mirror
  const learning=p.memory&&p.forecast&&p.reinforce&&!p.frozen&&p.pain.mode==='local'
  const follow=s.follow
  if(follow)delete s.follow
  for(const c of p.cells){
   const a=actions.get(c),previous=c.anemone.bend||0
   if(s.fins&&!c.hunter)D.posture(c,a)
   else if(a?.withdraw||a?.startled)c.anemone.bend=1
   else if(c.anemone.bend)c.anemone.bend=Math.max(0,c.anemone.bend-.25)
   if(mirror&&!c.hunter)I.learn(c,previous,learning&&a&&!a.integration.next.asleep,s.fins?c.anemone.fin.tail:undefined)
  }
  const old=s.tracks
  if(old?.length)s.tracks=[]
  if(s.mode==='revise'||!learning)return
  if(mirror&&follow)for(const tr of follow){
   const c=p.cells.find(v=>v.id===tr.viewer),a=actions.get(c)
   if(!a||a.integration.next.asleep||c.age!==tr.age+1)continue
   const k=tr.kind,ctx=c.anemone.context
   // Never override a newer lesson about the same pigment.
   if((ctx.recent?.[k]??null)!==tr.previous||c.anemone.checked?.[k]===c.age)continue
   const fish=p.cells.find(v=>v.id===tr.neighbor)
   const held=fish&&sight(p,c,fish,a)?fish.anemone.bend===1:null
   const body=I.record(ctx,mirror,held,tr.ripple,k,c.age)
   const level=s.fins?D.read(ctx,s.fins.mode,tr.tail,held,k,c.age):body
   const base=N.recall(ctx,N.features(c,k,p.plumes.mode==='blind')).risk
   const gain=M.watch(ctx,s.mode,tr.mark,k,true,c.age,S.traits(c))
   update(ctx,k,base,level,true,base,gain)
  }
  if(old?.length)for(const trace of old){
   const c=p.cells.find(v=>v.id===trace.viewer)
   const fish=p.cells.find(v=>v.id===trace.neighbor)
   if(!c||!fish||!sight(p,c,fish,actions.get(c)))continue
   const k=s.mode==='shifted'?(trace.kind+1)%4:trace.kind
   const ctx=c.anemone.context
   const base=N.recall(ctx,N.features(c,k,p.plumes.mode==='blind')).risk
   const bent=fish.anemone.bend===1
   if(mirror&&bent){
    const next={...trace,mark:M.pattern(fish.id),ripple:I.snap(c),age:c.age,previous:ctx.recent?.[k]??null}
    if(s.fins)next.tail=fish.anemone.fin.tail
    ;(s.follow??=[]).push(next)
    continue
   }
   const gain=M.modes[s.mode]?M.watch(ctx,s.mode,M.pattern(fish.id),k,bent,c.age,S.traits(c)):1
   update(ctx,k,base,bent?.8:0,true,base,gain)
  }
  for(const o of s.beds){
   if(o.shut!==p.t+120&&o.fold!==p.t)continue
   let nearest,d=15**2
   for(const c of p.cells){
    if(c.hunter)continue
    const r=distance(c,o)
    if(r<d){d=r;nearest=c}
   }
   if(!nearest)continue
   for(const c of p.cells){
    if(c.hunter||c===nearest||distance(c,o)<=13**2)continue
    const a=actions.get(c)
    if(!sight(p,c,o,a)||!sight(p,c,nearest,a))continue
    ;(s.tracks??=[]).push({viewer:c.id,neighbor:nearest.id,kind:o.kind})
   }
  }
 }
 return {modes,period,cycle,swap,tick,score,update,sight,finish}
})()
if(typeof module!=='undefined')module.exports=Turnover
