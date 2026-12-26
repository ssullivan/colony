'use strict'

// Short-horizon prey motion model. All vectors use the hunter's axes.
// Images are re-centered with the same optical cue as the burst learner.
const Intercept=(()=>{
 const clip=(v,r=1)=>Math.max(-r,Math.min(r,v))
 const dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0)
 const zeros=n=>Array(n).fill(0)
 function hatch(c){
  if(c.arms?.style===3)c.sprint={fatigue:0,strokes:0,energy:0}
  c.intercept={w:[zeros(8),zeros(8),zeros(8)],pending:null,lessons:0,error:0,
   direct:0,lead:0,last:null}
 }
 function initialize(p,version,mode){
  if(version>=108)(typeof module==='undefined'?Rivals:require('./rivals')).initialize(p,mode)
  p.hunting=version
  if(version>=107&&p.race)p.race.kills[3]=0
  for(const c of p.cells)if(c.hunter)hatch(c)
 }
 function enable(w,version=106,mode='learn'){
  if(![106,107,108].includes(version)||!['fixed','learn'].includes(mode))throw Error('Unknown hunting study')
  if(w.basins.some(p=>p.t||!p.patient||p.hunting))throw Error('Choose a fresh patient sea')
  if(version>=107){
   // Keep the budget. Replace a surplus ambusher in the founding shoal.
   const ambushers=w.basins.flatMap(p=>p.cells.filter(c=>c.hunter&&c.arms.style===1))
   if(ambushers.length>1)ambushers.at(-1).arms.style=3
  }
  if(w.ocean){w.ocean.hunting=version;w.ocean.rivals=mode}
  for(const p of w.basins)initialize(p,version,mode)
  return w
 }
 function clear(c){
  if(c.intercept)c.intercept.pending=null
 }
 function rotate(v,yaw){
  const u=Math.cos(yaw),s=Math.sin(yaw)
  return [v[0]*u+v[1]*s,v[1]*u-v[0]*s,v[2]]
 }
 // Compare a direct chase with a two- and a four-stroke intercept.
 // Score the predicted miss if the fish spends the same thrust on each.
 function forecast(m,t,v,previous,turn,thrust){
  const x=[...v.map(n=>clip(n/4)),...v.map((n,i)=>clip((n-previous[i])/3)),turn,thrust]
  const next=m.w.map((row,i)=>clip(v[i]+dot(row,x),5))
  const d=Math.hypot(...t),time=clip(d/5,4)
  const future=t.map((n,i)=>n+time*next[i])
  const choices=[0,2,4].map(h=>{
   const aim=t.map((n,i)=>n+h*next[i])
   const reach=Math.max(1,Math.hypot(...aim))
   const miss=Math.hypot(...future.map((n,i)=>n-aim[i]*time*4/reach))
   const cost=.3*Math.abs(Math.atan2(aim[1],aim[0]))+.04*h
   return {aim,h,miss,score:miss+cost}
  })
  const best=choices.reduce((a,b)=>b.score<a.score?b:a)
  return {x,next,aim:best.aim,h:best.h,miss:best.miss,direct:choices[0].miss}
 }
 function plan(p,c,a,h){
  const m=c.intercept
  if(!m||!p.forecast||!h.speed||!h.target)return
  const q=forecast(m,h.target,h.speed,c.hunt90.eye.speed,a.turn,a.thrust)
  a.intercept106=q
  return q
 }
 function commit(p,c,a){
  const m=c.intercept
  if(!m)return
  if(!p.memory){if(m.pending||m.lessons||m.last)hatch(c);return}
  const q=a.intercept106,old=m.pending,v=a.hunt90?.speed
  m.pending=null
  if(!q||!v||a.dead||a.withdraw||a.integration.next.asleep)return
  if(old){
   const err=v.map((n,i)=>n-old.next[i])
   m.error+=.12*(Math.hypot(...err)-m.error)
   if(!p.frozen&&p.reinforce&&p.hunt90.mode==='learn'){
    const residual=rotate(err,-old.yaw)
    for(let i=0;i<3;i++){
     const step=.13*clip(residual[i],2)/Math.max(1,dot(old.x,old.x))
     m.w[i]=m.w[i].map((w,j)=>clip(w+step*old.x[j],2))
    }
    m.lessons++
   }
  }
  const yaw=a.motionCue?.yaw??c.yawRate??0
  m.pending={x:q.x,next:rotate(q.next,yaw),yaw}
  if(q.used){
   if(q.h)m.lead++;else m.direct++
   m.last={age:c.age,h:q.h,miss:q.miss,direct:q.direct}
  }
 }
 // Modify fin force before drag and flow, never the final position.
 function sprint(c,a){
  const m=c.sprint
  const chase=a.hunt90?.target||a.rival108?.choice==='hunt'
  const hard=chase&&!a.rest&&!a.surfacing&&!a.withdraw&&!a.integration.next.asleep&&a.thrust>.65
  const effort=hard?(1-m.fatigue)**2:0
  a.stride=(a.stride??1)*(.95+.62*effort-.23*m.fatigue)
  a.burst107=effort
  a.cost+=.095*effort+.014*Math.abs(a.thrust)
 }
 function recover(c,a){
  const m=c.sprint
  const effort=a.burst107??0
  m.fatigue=Math.min(1,Math.max(0,m.fatigue+.26*effort-(a.rest?.065:.026)))
  if(effort>.1)m.strokes++
  m.energy+=.095*effort
 }
 return {sprint,recover,enable,initialize,hatch,clear,plan,commit,forecast,rotate}
})()
if(typeof module!=='undefined')module.exports=Intercept
