'use strict'

// Three competing motor readouts share a visual scene. The existing policy
// is the fourth choice, with score zero. No relationship lookup at decision
// time. Birth imprints the visible signature in both brains.
const Family=(()=>{
 const browser=typeof module==='undefined'
 const C=browser?Communication:require('./communication')
 const H=browser?Habitat:require('./habitat')
 const K=browser?Kelp:require('./kelp')
 const W=browser?TankWidth:require('./tank-width')
 const clip=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
 const wrap=(x,w)=>x-w*Math.round(x/w)
 const zero=n=>Array(n).fill(0)
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const names=['Own course','Following parent','Seeking kelp','Challenging hunter']
 // Initial inherited biases, deliberately explicit. No successful or failed
 // episode is inherited. Combinations are gated by the sensory projection.
 // bias, juvenile, adult imprint, separation, fry imprint, danger, danger
 // near fry, canopy, canopy under threat, hunger, breathing, pain
 const initial=[
  [-.47,.04,.12,1.42,0,-.76,0,0,0,-.29,-.72,-.3],
  [-.36,.02,0,0,0,-.13,0,.05,.91,-.18,-.6,-.12],
  [-.62,-.61,0,0,.05,-.12,1.95,0,0,-.32,-.75,-.52]
 ]
 function weights(){
  return {adult:zero(C.width),young:zero(C.width),delta:initial.map(r=>zero(r.length))}
 }
 function imprint(w,id){
  for(let i=0;i<w.length;i++)w[i]*=.8
  for(const i of C.code(id))w[i]=1
 }
 function birth(c,parent){
  const g=c.temporal.g,m=c.temporal.mind,old=parent.temporal
  let r=Math.imul(c.id,0x29d8173)^0x71bb
  const draw=()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296)
  g.family=(old.g.family??initial).map(row=>row.map(v=>clip(v+.035*(draw()-draw()),-3,3)))
  const w=m.family=weights()
  imprint(w.adult,parent.id)
  imprint((old.mind.family??=weights()).young,c.id)
 }
 const recognize=(w,id)=>clip((C.code(id).reduce((s,i)=>s+w[i],0)/4-.5)*2)
 function view(p,c,o,range){
  const x=wrap(o.x-c.x,W),y=wrap(o.y-c.y,720),z=o.z-c.z,d=x*x+y*y
  if(d+z*z>range*range||H.blocked(c,x,y,d,z,p.ledges))return null
  return {x,y,z,dist:Math.sqrt(d+z*z)}
 }
 function scene(p,c,a,danger){
  const w=c.temporal.mind.family
  let adult,young,cover,recognition=0,offspring=0,nearby=0
  if(w)for(const o of p.cells){
   if(o===c||o.hunter)continue
   const q=view(p,c,o,a.range)
   if(!q)continue
   const m=recognize(w.adult,o.id),f=recognize(w.young,o.id)*clip(1-o.age/180)
   if(m>recognition){adult=q;recognition=m}
   if(f>offspring){young=q;offspring=f}
   if(f&&danger)nearby=Math.max(nearby,f*clip(1-Math.hypot(q.x-danger.x,q.y-danger.y,q.z-danger.z)/80))
  }
  for(const b of p.forest.beds){
   const z=Math.max(c.z,K.crown(b)+12)
   const q=view(p,c,{x:b.x,y:b.y,z:b.bank?Math.min(z,K.bottom(b)-9):z},a.range)
   if(q&&(!cover||q.dist<cover.dist))cover=q
  }
  const youth=clip(1-c.age/180),risk=danger?clip(1-danger.dist/90):0
  const distance=adult?.dist??0
  const x=[1,youth,recognition*youth,recognition*youth*clip((distance-8)/21),offspring,risk,
   nearby,cover?1:0,cover?risk:0,c.body.hunger,c.body.breath,a.hurt?.severity??0]
  return {x,targets:[adult,cover,danger],risk,nearby,young:!!young}
 }
 function plan(p,c,a,danger){
  if(!p.memory||c.hunter||a.integration.next.asleep||a.surfacing||a.meal>=0||a.grip||c.nest?.load!=null)return
  const t=c.temporal,w=t.mind.family
  if(!w&&!danger&&!t.mind.familyTrace)return
  const {x,targets,risk,nearby,young}=scene(p,c,a,danger)
  const logits=(t.g.family??initial).map((row,k)=>dot(row,x)+(w?dot(w.delta[k],x):0))
  let best=0,v=0
  for(let k=0;k<3;k++)if(targets[k]&&logits[k]>v){v=logits[k];best=k+1}
  a.family={x,logits,best,risk,nearby,young}
  if(!best)return
  const q=targets[best-1],angle=wrap(Math.atan2(q.y,q.x)-c.a,Math.PI*2)
  // Only motor execution is fixed. The third output also powers contact.
  const power=clip(2*v),mix=clip(2.4*v)
  a.turn+=mix*(clip(2.9*angle-.7*(c.yawRate||0),-1)-a.turn)
  a.thrust+=mix*(clip((q.dist-6)/13,.15,1)*clip(Math.cos(angle),.18,1)-a.thrust)
  a.dive+=mix*(clip(q.z/10-.34*c.vz,-1)-a.dive)
  a.behavior=names[best]
  if(best===3){
   a.family.force=power
   a.cost+=.055*power
   a.thrust+=mix*(Math.max(.3,Math.cos(angle))-a.thrust)
  }
 }
 // A charge can interrupt one strike on contact. No remote protection.
 function resolve(p,actions,pain){
  for(const [c,a] of actions){
   const force=a.family?.force
   if(!force||!p.cells.includes(c)||a.withdraw||a.integration.next.asleep)continue
   for(const h of p.cells){
    const ha=actions.get(h)
    if(!h.hunter||!ha||h.digest||ha.repelled||ha.integration.next.asleep)continue
    const q=view(p,c,h,16)
    if(!q||q.x*Math.cos(c.a)+q.y*Math.sin(c.a)<.35*q.dist)continue
    const push=force*a.thrust*(.65+.5*c.arms.power+.32*c.arms.spines)
    if(push<.35+.55*h.arms.power)continue
    ha.repelled=true;a.family.contact=true
    h.digest=12;h.recovering=p.t+13;c.flare=p.t+12
    const scale=push/Math.max(1,q.dist)
    h.body.vx+=scale*q.x;h.body.vy+=scale*q.y;h.vz+=scale*q.z
    if(p.pain)pain.defend(h,c)
    break
   }
  }
 }
 function finish(p,c,a){
  const m=c.temporal.mind
  if(!p.memory){delete m.family;delete m.familyTrace;return}
  if(p.frozen||!p.reinforce){delete m.familyTrace;return}
  const o=a.family,r=m.familyTrace
  if(!o){delete m.familyTrace;return}
  if(!o.best&&!r)return
  const counters=p.familyStats??={follow:0,cover:0,charge:0,contact:0,updates:0}
  if(o.best)counters[['follow','cover','charge'][o.best-1]]++
  if(o.contact)counters.contact++
  if(r){
   r.pain=Math.max(r.pain,o.x[11])
   if(!--r.left){
    const relief=r.risk-o.risk
    const safety=r.nearby&&o.young?r.nearby-o.nearby:0
    const reward=clip(relief+safety-.65*r.pain-(c.body.breath-r.breath)*.4,-1,1)
    const w=(m.family??=weights()).delta[r.k]
    const change=.25*(reward-dot(w,r.x))/dot(r.x,r.x)
    for(let j=0;j<w.length;j++)w[j]=clip(w[j]+change*r.x[j],-.8,.8)
    counters.updates++;delete m.familyTrace
   }
  }
  if(!m.familyTrace&&o.best&&o.risk>0)
   m.familyTrace={k:o.best-1,x:o.x,risk:o.risk,nearby:o.nearby,breath:o.x[10],pain:0,left:12}
 }
 return {names,initial,birth,plan,finish,resolve,recognize}
})()
if(typeof module!=='undefined')module.exports=Family
