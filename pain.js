'use strict'

// Nociception in the swimmer's own frame. Only contact physics reads a
// surface normal. A brain gets eight bounded signals and no cause label.
const Pain=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const names=['Snout','Tail','Left flank','Right flank','Back','Belly','Gills','Gut']
 const sites=[[13,0,0],[-21,0,0],[1,-5,0],[1,5,0],[0,0,-7],[0,0,6],[7,0,0],[-4,0,2]]
 const modes={local:'Body map',pooled:'Pooled touch',silent:'New signals muted'}
 const zeros=()=>Array(8).fill(0)
 const bound=x=>Math.max(0,Math.min(1,x))
 const signed=x=>Math.max(-1,Math.min(1,x))
 const round=x=>Math.round(32*bound(x))/32
 function hatch(c,parent){
  let state=Math.imul(c.id,0xc26ca5ab)
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  // Three projections per site, with inherited signs and strengths.
  const wires=Array.from({length:24},(_,i)=>{
   const source=parent?.pain?.wires[i]
   return source==null?(i<8?.82:i<16?-.5:.36)+.15*(draw()-draw()):signed(source+.09*(draw()-draw()))
  })
  c.pain={wires,acute:zeros(),sore:zeros(),levels:zeros(),hits:0,withdrawals:0,exposure:0}
 }
 function enable(w,mode='local'){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown pain mode')
  for(const p of w.basins){
   if(!p.ledges)throw Error('Start with a reef column')
   if(p.pain)continue
   p.pain={mode,since:p.t}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 function pulse(c,k,strength){
  const m=c.pain,q=bound(strength)
  if(!q)return
  m.acute[k]=Math.max(m.acute[k],q)
  m.sore[k]=bound(m.sore[k]+.24*q*q)
  m.levels[k]=round(m.acute[k]+m.sore[k]*(1-m.acute[k]))
 }
 function strike(c,x,y,z,force){
  if(!c.pain||force<=.35)return
  const u=Math.cos(c.a),v=Math.sin(c.a),cp=Math.cos(c.pitch),sp=Math.sin(c.pitch)
  const along=x*u+y*v,side=y*u-x*v
  const front=along*cp+z*sp,vertical=z*cp-along*sp
  const bank=c.hydro?c.roll||0:0,cr=Math.cos(bank),sr=Math.sin(bank)
  const right=side*cr+vertical*sr,down=vertical*cr-side*sr
  const size=Math.hypot(front,right,down)
  if(!size)return
  const intensity=bound((force-.35)/2.1)/size
  for(const [k,q] of [[front>0?0:1,front],[right<0?2:3,right],[down<0?4:5,down]]){
   const level=Math.abs(q)*intensity
   pulse(c,k,level)
   if(c.warning)c.warning.touch[k]=Math.max(c.warning.touch[k],round(level))
  }
  c.pain.hits++
 }
 // Resolve displacements point out of the obstacle. Project the incoming
 // velocity onto the opposite normal so sliding along rock stays painless.
 function wall(c,old){
  const x=old.x-c.x,y=old.y-c.y,z=old.z-c.z
  const d=Math.hypot(x,y,z)
  if(d)strike(c,x,y,z,(x*old.vx+y*old.vy+z*old.vz)/d)
 }
 function defend(h,c){
  const dx=h.x-c.x,dy=h.y-c.y
  strike(c,dx-Math.round(dx/lakeWidth)*lakeWidth,dy-Math.round(dy/720)*720,h.z-c.z,1.5+.7*h.arms.power)
  pulse(h,0,.55+.42*c.arms.spines)
  h.pain.hits++
 }
 function tick(c){
  const m=c.pain
  for(let k=0;k<8;k++){
   m.acute[k]*=.76
   m.sore[k]*=c.temporal.asleep?.965:.986
   if(m.acute[k]<.002)m.acute[k]=0
   if(m.sore[k]<.002)m.sore[k]=0
   m.levels[k]=round(m.acute[k]+m.sore[k]*(1-m.acute[k]))
  }
  // A distressed gill or an aversive digestive response is already a
  // sensory signal. Never consult oxygen concentration or meal value.
  m.levels[6]=Math.max(m.levels[6],round(c.body.distress))
  m.levels[7]=Math.max(m.levels[7],round(c.gut.nausea))
  m.exposure+=Math.max(...m.levels)
 }
 function sense(p,c){
  const mode=p.pain.mode
  if(mode==='silent')return null
  const levels=c.pain.levels
  const severity=Math.max(...levels)
  if(!severity)return null
  if(mode==='local')return {levels,severity}
  const pooled=levels.slice()
  let square=0
  for(let k=0;k<6;k++)square+=levels[k]**2
  pooled.fill(round(Math.sqrt(square/6)),0,6)
  return {levels:pooled,severity,pooled:true}
 }
 function project(c,s,nerves){
  for(let i=0;i<24;i++)nerves[i]+=s.levels[i%8]*c.pain.wires[i]
 }
 function reflex(a,s){
  if(!s||a.integration.next.asleep||a.rest||a.evade||a.alarm||a.relay||a.surfacing||
     a.integration.sky.hazard||a.contact?.ascent)return
  const [nose,tail,left,right,back,belly,gills]=s.levels
  const skin=Math.max(nose,tail,left,right,back,belly)
  if(skin<.16&&gills<.16)return
  if(gills>=.16){
   a.dive=Math.min(a.dive,-Math.min(1,1.8*gills))
   a.behavior='Seeking air'
  }else if(s.pooled){
   a.thrust*=.45
   a.behavior='Braking after contact'
  }else{
   const turn=left-right,lift=back-belly
   a.turn=signed(a.turn*(1-Math.abs(turn))+1.4*turn)
   a.dive=signed(a.dive*(1-Math.abs(lift))+1.4*lift)
   if(nose>.34)a.thrust=Math.min(a.thrust,-.62*nose)
   if(tail>.25)a.thrust=Math.max(a.thrust,.89*tail)
   a.behavior='Withdrawing from contact'
  }
  a.withdraw=true
  delete a.choice;delete a.policy;delete a.pursuit
 }
 return {names,sites,modes,hatch,enable,tick,sense,project,pulse,strike,wall,defend,reflex}
})()
if(typeof module!=='undefined')module.exports=Pain
