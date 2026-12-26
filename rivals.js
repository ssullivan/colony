'use strict'

// The optical and contact functions are the only parts that measure bodies.
// A policy receives a retinal sample and its own internal state, never a fish.
const Rivals=(()=>{
 const witnesses=new WeakMap()
 const names=['hunt','avoid','ignore']
 const clip=(x,r=1)=>Math.max(-r,Math.min(r,x))
 const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0)
 const zeros=n=>Array(n).fill(0)
 const round=(x,k)=>Math.round(k*x)/k
 function size(c){
  const growth=.59+.41*Math.min(1,c.age/360)
  return growth*(.69+.39*c.arms.power+.22*(c.morph100?.build??.5)+(c.arms.style===3?.16:0))
 }
 function fits(c,o){
  return size(o)<size(c)*(.77+.19*c.arms.power)
 }
 // One shared hunting ground in basins already founded by two hunters.
 // No extra residents, relocation after birth or guaranteed visibility.
 function shared(w){
  const browser=typeof module==='undefined',H=browser?Habitat:require('./habitat')
  for(const p of w.basins){
   if(p.t)throw Error('Only seed a fresh habitat')
   const [c,o]=p.cells.filter(h=>h.hunter)
   if(!o)continue
   const width=browser?TankWidth:require('./tank-width')
   for(let j=0;j<12;j++){
    const angle=c.a+j*2.4,x=c.x+40*Math.cos(angle),y=c.y+40*Math.sin(angle)
    const pos={x,y,z:c.z}
    if(x<10||x>width-10||y<10||y>710||!H.clear(pos,8)||
       p.cells.some(h=>h!==o&&Math.hypot(h.x-x,h.y-y,h.z-c.z)<20)||
       H.blocked(c,x-c.x,y-c.y,1600,0,p.ledges)||H.ledges.resolve(p.ledges,pos,8))continue
    Object.assign(o,pos)
    o.body.pressure=(browser?Body:require('./body')).pressure(o.z)
    break
   }
  }
  return w
 }
 function hatch(c){
  c.rival={w:names.map(()=>zeros(24)),track:null,episode:null,last:null,
   counts:zeros(3),updates:0,changed:0,meals:0,rebuffed:0,lessons:0,encounters:0}
 }
 function clear(c){
  if(c.rival)c.rival.episode=c.rival.track=null
 }
 function initialize(p,mode='learn'){
  p.rivals={mode}
  for(const c of p.cells)if(c.hunter)hatch(c)
 }
 // A visible silhouette is foreshortened. Binocular disparity and edge
 // localization get coarser with poor contrast. Noise does not draw from
 // the ocean RNG or change when the inspector asks again.
 function image(c,o,dx,dy,dz,d,t){
  const angle=Math.atan2(dy,dx),aspect=Math.cos(o.a-angle)
  const yaw=angle-c.a
  const contrast=clip(c.hydro?.skin?.contrast??.6)
  const blur=1.35-.67*contrast
  const phase=.67*t+3.17*yaw+2.81*c.a
  const disparity=Math.max(1,Math.round(540/Math.max(3,d)+blur*Math.sin(phase)))
  const span=Math.max(1,Math.round(60*Math.atan2(16*size(o)*(1-.29*Math.abs(aspect)),Math.max(3,d))+blur*Math.cos(phase*1.31)))
  // Sample the tall sail, serrated crest, luminous stalk or swept fins
  // as overlapping visual traits. There is no categorical species input.
  const [sail,crest,stalk,stream]=[[1,.16,0,.4],[.35,1,0,.18],[.1,.1,1,.1],[.46,.23,0,1]][o.arms.style]
  const edges=[sail,crest,stalk,stream].map((v,i)=>round(clip(v+.12*blur*Math.sin(phase+i)),6))
  return {span,disparity,edges,facing:round(aspect,4),flash:+!!o.patient?.glow,
   bearing:round(yaw,12),slope:round(dz/d,12),pattern:round(o.arms.pattern,4)}
 }
 function estimate(prev,v){
  const range=540/v.disparity
  const raw=clip(Math.tan(Math.min(1.37,v.span/60))*range/(16*(1-.29*Math.abs(v.facing))),2)
  const front=Math.cos(v.bearing),side=Math.sin(v.bearing)
  const same=prev&&Math.abs(range-prev.range)<Math.max(13,range*.38)&&
   front*prev.front+side*prev.side>.68&&v.edges.every((n,i)=>Math.abs(n-prev.edges[i])<.5)
  const size=same?.68*prev.size+.32*raw:raw
  const closing=same?clip((prev.range-range)/5):0
  return {...v,range,front,side,size,closing,same:!!same}
 }
 function sense(p,c,range,world){
  let best=null,distance=range
  for(const o of p.cells){
   if(!o.hunter||o===c||o.parent===c.id||c.parent===o.id)continue
   let x=o.x-c.x,y=o.y-c.y
   if(!p.ledges?.ocean){
    const width=typeof module==='undefined'?TankWidth:require('./tank-width')
    x-=width*Math.round(x/width);y-=720*Math.round(y/720)
   }
   const z=o.z-c.z,d=Math.hypot(x,y,z)
   if(d>=distance||world.blocked(c,x,y,x*x+y*y,z,p.ledges))continue
   best={body:o,contact:d<16,view:image(c,o,x,y,z,Math.max(.1,d),p.t)}
   distance=d
  }
  return best
 }
 // Learned residuals specialize on the outline and broad size band. The
 // estimated scale of one's own body is coarse, independent of jaw physics.
 function choose(m,s,hunger,own,ready,competition){
  const relative=clip((own-s.size)*2.2)
  const danger=clip(-s.facing*.5+s.closing*.5)
  const small=Math.max(0,relative),large=Math.max(0,-relative)
  const features=[small,1-Math.abs(relative),large].flatMap(v=>s.edges.map(x=>v*x))
  const x=[...features,...s.edges.map(v=>v*.4),.22,s.pattern*.32,s.flash*.35,
   danger*.45,s.closing*.3,hunger*.35,clip(s.range/100)*.26,competition*.35]
  const prior=[-.1+relative*.98+.36*hunger-.17*danger-.35*competition,
   -.04-relative*.91+.32*danger+.14*(1-clip(s.range/90)),.24+.09*competition]
  const scores=m.w.map((row,i)=>prior[i]+dot(row,x))
  function winner(values){
   const k=ready&&values[0]>values[1]?0:1
   return values[k]>values[2]?k:2
  }
  const k=winner(scores)
  return {x,k,choice:names[k],scores,prior,changed:k!==winner(prior)}
 }
 function plan(p,c,a,range,world){
  if(!c.rival||!p.memory||p.hunt90.mode==='off'||a.integration.next.asleep||
     a.integration.sky.hazard||a.contact?.ascent||c.surfacing||c.body.distress>.34)return
  const sensed=sense(p,c,range,world)
  if(!sensed)return
  const s=estimate(c.rival.track,sensed.view)
  const own=round(.6+.4*Math.min(1,c.age/360),5)
  const competition=a.sight90&&Math.hypot(...a.sight90)<s.range?1:0
  const q=choose(c.rival,s,c.body.hunger,own,a.ready90&&!a.victim&&a.meal<0,competition)
  a.rival108={...q,s}
  witnesses.set(a,sensed.body)
  // Attribution stays in the transient physical action. Do not retain a
  // reference in the network, a save, or a browser worker snapshot.
  if(q.k===0&&sensed.contact)a.victim=sensed.body
  return q.k!==2
 }
 function steer(c,a,motor){
  const q=a.rival108,s=q.s,away=q.k===1
  const sign=away?-1:1
  const yaw=c.a+s.bearing
  const offset=Math.sqrt(Math.max(0,1-s.slope*s.slope))
  const target=[Math.cos(yaw)*offset,Math.sin(yaw)*offset,s.slope].map(n=>n*sign*s.range)
  motor(c,a,...target,.93,1)
  a.cost+=.024;a.stride=1+.5*c.arms.power
  a.behavior=away?'Evading rival':'Hunting rival'
  if(away){a.victim=null;a.meal=-1}
 }
 function enabled(p){
  return p.memory&&p.reinforce&&!p.frozen&&p.rivals.mode==='learn'&&p.hunt90.mode==='learn'
 }
 function update(p,m,k,x,reward,rate=.58){
  if(!enabled(p))return
  const row=m.w[k],step=rate*(reward-dot(row,x))/Math.max(1,dot(x,x))
  for(let i=0;i<x.length;i++)row[i]=clip(row[i]+step*x[i],1.6)
  m.updates++
 }
 function finish(p,c,a){
  const m=c.rival,q=a.rival108
  if(!m)return
  if(!p.memory){if(m.updates||m.last)hatch(c);return}
  if(a.dead||a.surfacing||a.integration.next.asleep||a.withdraw||p.hunt90.mode==='off'){
   clear(c);return
  }
  const e=m.episode
  if(e&&(!q||!q.s.same||q.k!==e.k)){
   // A lost pursuit costs effort. Escaping a closing rival is a success.
   if(e.n>=3&&!a.contested90)update(p,m,e.k,e.x,e.k===0?-.46:e.k===1&&e.threat?.6:.05)
   m.episode=null
  }
  m.track=q?.s??null
  if(!q)return
  if(!q.s.same)m.encounters++
  if(!m.episode){
   m.episode={x:q.x,k:q.k,n:0,start:q.s.range,threat:false}
   m.counts[q.k]++;m.changed+=+q.changed
  }
  const r=m.episode
  r.n++
  r.threat||=q.s.closing>.4&&q.s.facing<-.5
  const won=q.k===0&&a.catch90==='landed'
  const failed=q.k===0&&a.catch90==='defended'
  let outcome=null
  if(won){
   m.meals++;outcome='Caught rival'
   update(p,m,0,q.x,.75)
  }else if(failed||a.challenged108){
   if(failed)m.rebuffed++
   outcome=failed?'Strike repelled':'Under attack'
   update(p,m,0,q.x,-.9);update(p,m,1,q.x,1.05);update(p,m,2,q.x,-.5)
  }else if(r.n>=12){
   const closing=clip((r.start-q.s.range)/18)
   const payoff=[.48*closing-.26,r.threat?.38-.4*closing:-.28,r.threat?-.6:.33]
   update(p,m,r.k,r.x,payoff[r.k])
   outcome=['Pursuit reviewed','Retreat reviewed','Passed by'][r.k]
  }
  if(outcome)m.episode=null
  m.last={age:c.age,choice:q.choice,scores:q.scores,prior:q.prior,range:q.s.range,
   estimate:q.s.size,changed:q.changed,outcome:outcome||m.last?.outcome||null}
 }
 function digest(p,c,r,share,signal){
  if(enabled(p)&&c.rival){
   update(p,c.rival,0,r.rival108,signal,.8*share);c.rival.lessons++
  }
 }
 return {shared,witness:(a,c)=>witnesses.get(a)===c,names,size,fits,hatch,initialize,clear,image,estimate,choose,plan,steer,finish,digest}
})()
if(typeof module!=='undefined')module.exports=Rivals
