'use strict'

// All estimates are in a local frame aligned with this swimmer at hatch.
// Only the receptor needs the physical heading or the environment.
const Undertow=(()=>{
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const judge=typeof module==='undefined'?(typeof Judgment==='undefined'?null:Judgment):require('./judgment')
 const horizon=40,interval=4,fee=.0015
 const clip=x=>Math.max(-1,Math.min(1,x))
 const metric=()=>({n:0,model:0,hold:0,linear:0,turns:0,hits:0,calls:0})
 const bank=()=>({fit:[0,0,0,0,0],weights:[1,1]})
 function hatch(p,c,parent){
  let state=(p.anticipation.seed^Math.imul(c.id,0x92c812b3))>>>0
  function draw(){
   state=(Math.imul(state,1664525)+1013904223)>>>0
   return state/4294967296
  }
  // Inherit receptor projections, never a parent's trained forecast.
  const genes=Array.from({length:24},(_,i)=>{
   const old=parent?.line.genes[i]
   return old?[draw()<.04?Math.floor(draw()*4):old[0],clip(old[1]+.1*(draw()-draw()))]:
    [i%4,(draw()-.5)*.72]
  })
  c.line={genes,yaw:0,clock:0,queue:[],history:[],banks:[bank(),bank()],score:metric()}
 }
 function enable(w,mode='predict'){
  for(const p of w.basins){
   if(p.anticipation)continue
   p.basin.swell=w.open?Math.sin((p.t-w.since)*2*Math.PI/320):0
   p.anticipation={mode,since:p.t,seed:(p.state^0xd1948a6f)>>>0,score:metric(),energy:0}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function sense(p,c){
  const sample=p.liquid?reef.fluid:reef.water
  const top=sample(p,c,c.z-3),bottom=sample(p,c,c.z+3)
  const u=Math.cos(c.a),v=Math.sin(c.a)
  const x=top.x-bottom.x,y=top.y-bottom.y
  const signal=d=>Math.round(32*clip(50*d))/32
  return [signal(x*u+y*v),signal(y*u-x*v)]
 }
 function rotate(x,y,a){
  const u=Math.cos(a),v=Math.sin(a)
  return [x*u-y*v,x*v+y*u]
 }
 const limit=(x,y)=>{
  const r=Math.max(1,Math.hypot(x,y))
  return [x/r,y/r]
 }
 // Two low-pass traces share a pair of learned coefficients across axes.
 // Predict first. Only a later commit can reveal a training label.
 function predict(m,senses){
  const [x,y]=rotate(...senses,m.yaw)
  const fast=m.fast||[x,y],slow=m.slow||[x,y]
  const fx=fast[0]+.25*(x-fast[0]),fy=fast[1]+.25*(y-fast[1])
  const sx=slow[0]+.05*(x-slow[0]),sy=slow[1]+.05*(y-slow[1])
  const dx=(fx-sx)*2.5,dy=(fy-sy)*2.5
  // Rapid departures from the fast trace require their own calibration.
  // Keep passage turbulence from unlearning the slower open-water pattern.
  const rough=+((x-fx)**2+(y-fy)**2>.12**2||dx*dx+dy*dy>.65**2)
  const [a,b]=m.banks[rough].weights
  const [px,py]=limit(a*fx+b*dx,a*fy+b*dy)
  return {x,y,fx,fy,sx,sy,dx,dy,px,py,rough}
 }
 function project(p,c,nerves){
  const m=c.line,now=sense(p,c),q=predict(m,now)
  const future=rotate(q.px,q.py,-m.yaw)
  const choice=p.anticipation.mode==='review'?judge.choose(p,c,q.rough):null
  const mode=choice?judge.modes[choice.arm]:p.anticipation.mode
  const linear=rotate(...limit(q.fx+q.dx,q.fy+q.dy),-m.yaw)
  const forecast=mode==='predict'?future:mode==='trend'?linear:now
  const values=now.concat(p.memory&&p.forecast?forecast:now)
  if(mode!=='blind')for(let i=0;i<m.genes.length;i++){
   const [channel,weight]=m.genes[i]
   nerves[i]+=weight*values[channel]
  }
  return {now,future,linear,q,choice,mode}
 }
 // Discounted least squares with a small ridge prior for constant rate of change.
 function fit(m,q,x,y){
  const [aa,ab,bb,ax,bx]=m.fit
  const a=.975*aa+q.fx*q.fx+q.fy*q.fy
  const b=.975*ab+q.fx*q.dx+q.fy*q.dy
  const d=.975*bb+q.dx*q.dx+q.dy*q.dy
  const u=.975*ax+q.fx*x+q.fy*y,v=.975*bx+q.dx*x+q.dy*y
  m.fit=[a,b,d,u,v]
  const r=1,det=(a+r)*(d+r)-b*b
  m.weights=[2*clip(((d+r)*(u+r)-b*(v+r))/(2*det)),2*clip(((a+r)*(v+r)-b*(u+r))/(2*det))]
 }
 function score(s,q,x,y){
  const [lx,ly]=limit(q.fx+q.dx,q.fy+q.dy)
  s.n++
  s.model+=(x-q.px)**2+(y-q.py)**2
  s.hold+=(x-q.x)**2+(y-q.y)**2
  s.linear+=(x-lx)**2+(y-ly)**2
  const turn=q.x*x+q.y*y<0,call=q.x*q.px+q.y*q.py<0
  s.turns+=+turn;s.calls+=+call;s.hits+=+(turn&&call)
 }
 function learn(m,q,stats,frozen){
  m.fast=[q.fx,q.fy];m.slow=[q.sx,q.sy]
  if(m.clock++%interval)return
  let old
  if(m.queue.length===horizon/interval){
   old=m.queue.shift()
   score(m.score,old,q.x,q.y)
   score(stats,old,q.x,q.y)
   if(!frozen)fit(m.banks[old.rough],old,q.x,q.y)
   const [lx,ly]=limit(old.fx+old.dx,old.fy+old.dy)
   m.history.push({lx,ly,x:q.x,y:q.y,px:old.px,py:old.py,hx:old.x,hy:old.y})
   if(m.history.length>64)m.history.shift()
  }
  m.queue.push(q)
  return old
 }
 function commit(p,c,action){
  const m=c.line,sys=p.anticipation
  if(!p.memory||!p.forecast||action.integration.next.asleep){
   m.queue.length=m.history.length=m.clock=0
   m.fast=m.slow=null
   if(!p.memory){m.banks=[bank(),bank()]}
  }else{
   const old=learn(m,action.shear.q,sys.score,p.frozen)
   if(p.judgment){
    if(old&&!p.frozen)judge.calibrate(c.review,old.rough,m.history.at(-1))
    c.e-=judge.fee;p.judgment.energy+=judge.fee
   }
   c.e-=fee;sys.energy+=fee
  }
  const yaw=c.a-action.heading
  m.yaw+=Math.round(Math.atan2(Math.sin(yaw),Math.cos(yaw))*128)/128
 }
 return {hatch,enable,horizon,interval,fee,metric,sense,predict,project,learn,commit,rotate}
})()
if(typeof module!=='undefined')module.exports=Undertow
