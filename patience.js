'use strict'

// Private estimates for an ordinary feeding approach. Inputs end at the
// grazer's own touch, hunger, age and remembered colors. No colony handle.
const Patience=(()=>{
 const modes={off:'Original reef',direct:'Eat directly',test:'Always test',innate:'Inherited choice',learn:'Learn from touch',shift:'Misplace colors'}
 const delay=10,span=32
 const clamp=x=>Math.max(0,Math.min(1,x))
 function born(c,parent,seed){
  let h=2166136261
  for(const ch of 'wait/'+seed+'/'+c.id)h=Math.imul(h^ch.charCodeAt(0),16777619)
  const draw=()=>((h=(Math.imul(h,1664525)+1013904223)>>>0)/4294967296)
  const old=parent?.anemone.fin?.patience
  c.anemone.fin.patience=old==null?draw():clamp(old+.14*(draw()-draw()))
 }
 function enable(w,mode){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown feeding rule')
  for(const p of w.basins){
   const f=p.anemones?.fins
   if(f?.mode!=='local')throw Error('Learn by tail first')
   if(mode==='off')delete f.patience
   else f.patience=mode
   for(const c of p.cells){
    if(f.patience&&c.anemone.fin.patience==null)born(c,null,f.seed)
    const m=c.anemone.context.patience
    if(m)m.pending=null
   }
  }
 }
 function memory(){
  return {seen:0,hits:0,by:Array(4).fill(null),won:0,lost:0,pending:null,last:null,choices:0,
   changed:0,waits:0,tests:0,loss:0,baseline:0}
 }
 function ready(p,a){
  return p.memory&&p.reinforce&&p.forecast&&!p.frozen&&p.pain.mode==='local'&&!a.integration.next.asleep
 }
 function estimate(gene,hunger,age,m,k,mode){
  const adaptive=mode==='learn'||mode==='shift'
  const last=m?.by[mode==='shift'?(k+2)%4:k]
  const confidence=last ? .94*Math.exp(-(age-last.age)/260):0
  const prior=m?.seen?(1.2+m.hits)/(3+m.seen):.4
  const danger=adaptive?prior+confidence*(Number(last?.hurt??false)-prior):.4
  const recovery=adaptive?(1.5+(m?.won??0))/(2+(m?.won??0)+(m?.lost??0)):.75
  // Relative values in meal units. Hunger raises the cost of waiting.
  const cost=Math.max(0,.05+.32*hunger+.32*(.5-gene))
  const meal=1-2*danger
  const sample=(1-danger)*recovery-.1-cost
  const tap=mode==='test'||mode!=='direct'&&sample>meal
  return {k,danger,recovery,cost,meal,sample,tap}
 }
 function choose(c,v,mode){
  const m=c.anemone.context.patience,k=v.kind,gene=c.anemone.fin.patience
  // A recent test already paid for the next approach.
  if(m?.by[k]?.tap&&c.age-m.by[k].age<span)return
  const choice=estimate(gene,c.body.hunger,c.age,m,k,mode)
  choice.inherited=estimate(gene,c.body.hunger,c.age,null,k,'innate').tap
  return choice
 }
 function waiting(c){
  const v=c.anemone.context.patience?.pending
  return v&&c.age-v.age<delay?v:null
 }
 function settle(m,won){
  m[won?'won':'lost']++
  m.pending=null
 }
 function tick(p,c,a){
  const m=c.anemone.context.patience,v=m?.pending
  if(!v)return
  if(!ready(p,a)){m.pending=null;return}
  if(c.age-v.age>=span)settle(m,false)
  if(a.hover)m.waits++
 }
 function allowed(a){
  return !a.startled&&!a.withdraw&&a.maneuver==null&&!a.face?.near&&!a.rim
 }
 function learn(c,k,pulse,tap,choice){
  const m=c.anemone.context.patience??=memory(),age=c.age+1,hurt=pulse>.15
  if(m.pending&&!tap&&m.pending.k===k)settle(m,!hurt)
  if(choice){
   m.choices++
   if(choice.tap!==choice.inherited)m.changed++
   if(tap)m.tests++
   m.loss+=(choice.danger-Number(hurt))**2
   m.baseline+=(.4-Number(hurt))**2
   m.last={...choice,hurt,age}
  }
  m.seen++;m.hits+=Number(hurt)
  m.by[k]={hurt,age,tap}
  if(tap&&!hurt){
   if(m.pending)settle(m,false)
   m.pending={age,k}
  }
 }
 return {modes,delay,span,born,enable,memory,ready,estimate,choose,waiting,tick,allowed,learn}
})()
if(typeof module!=='undefined')module.exports=Patience
