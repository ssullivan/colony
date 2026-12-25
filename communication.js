'use strict'

// A private associative readout alongside the inherited transmitter. No
// caller table, sender intent, source range or world position is stored.
const Communication=(()=>{
 const width=128,windowTicks=24,threshold=.12
 // Four sparse projections of the stable pulse signature. Each group
 // activates one of 32 inputs. Different senders can overlap and interfere.
 function code(id){
  let x=Math.imul(id^0x736ef12d,0x9e3779b1)>>>0
  x=Math.imul(x^(x>>>16),0x85ebca6b)
  x^=x>>>13
  return [x&31,32+(x>>>5&31),64+(x>>>10&31),96+(x>>>15&31)]
 }
 const fade=(w,now,g)=>2**(-Math.max(0,now-w.at)/g.half)
 // A caller alone cannot distinguish two opposite calls from one fish.
 // Bind the pulse signature to its band, backing off to the shared band
 // when the combination is unfamiliar. Only experienced events train it.
 function listening(p,c){
  return !!p.social&&p.pursuit?.mode==='blend'&&p.outcomes?.policy==='selective'&&
   p.social.words!=='off'&&!(p.predation&&c.hunter)
 }
 const conjunction=(id,k)=>code(id^Math.imul(k+1,0x45d9f3b))
 function learnWord(w,r,now,genes){
  // Direct experience takes priority over an associated familiar call.
  const y=r.food||r.danger?+(r.food>0)-+(r.danger>0):r.teacher
  if(y==null)return
  const m=w.words??={at:now,pair:Array(width).fill(0),band:Array(8).fill(0)}
  const decay=fade(m,now,genes)
  for(const row of [m.band,m.pair])for(let i=0;i<row.length;i++)row[i]*=decay
  m.at=now
  m.band[r.k]+=genes.rate*(y-m.band[r.k])
  if(r.id!=null)for(const j of conjunction(r.id,r.k))m.pair[j]+=genes.rate*(y-m.pair[j])
 }
 function meaning(p,c,id,k,genes){
  const m=c.temporal.mind.social.w.words
  if(!m)return 0
  const decay=fade(m,p.t,genes)
  if(p.social.mode==='individual'&&p.social.words!=='band'&&id>=0){
   const v=conjunction(id,k).map(j=>m.pair[j]).sort((a,b)=>a-b)
   const pair=decay*(v[1]+v[2])*.5
   if(Math.abs(pair)>threshold)return pair
  }
  return decay*m.band[k]
 }
 // Use three resolved shell percepts on a visible shelf. Normalized
 // area is invariant to rotation, reflection, order and uniform scale.
 // A partial, crowded or ambiguous reading can yield no cue.
 function shape(slots){
  const shells=slots.filter(o=>!o.stone&&!o.age&&!o.miss)
  if(shells.length!==3)return
  const [a,b,c]=shells
  const u=b.front-a.front,v=b.side-a.side,x=c.front-a.front,y=c.side-a.side
  const lengths=[u*u+v*v,x*x+y*y,(x-u)**2+(y-v)**2]
  if(Math.min(...lengths)<36||Math.max(...lengths)>32**2||
     Math.max(...shells.map(o=>o.down))-Math.min(...shells.map(o=>o.down))>4)return
  const area=2*Math.sqrt(3)*Math.abs(u*y-v*x)/(lengths[0]+lengths[1]+lengths[2])
  if(area>.3&&area<.72)return
  return {k:area<=.3?6:7,center:['front','side','down'].map(key=>(a[key]+b[key]+c[key])/3)}
 }
 function readMark(p,c,a,state,genes){
  if(!state)return
  const glyph=shape(state.slots)
  if(!glyph)return
  const d=['front','side','down'].map((key,i)=>state.anchor[key]+glyph.center[i])
  const range=Math.hypot(...d)
  if(range<1)return
  a.mark={k:glyph.k,range,direction:d.map(x=>x/range),meaning:meaning(p,c,-1,glyph.k,genes)}
 }
 function consolidate(p,c,a,genes){
  const s=c.temporal.mind.social,r=s.mark
  if(!p.reinforce||p.frozen||c.temporal.asleep||!p.nests||!listening(p,c)){
   if(r)delete s.mark
   return
  }
  const teacher=Math.abs(a.contact?.meaning)>threshold?a.contact.meaning:undefined
  if(r){
   r.food+=a.intake||0
   r.danger+=+a.integration.sky.hazard
   if(a.mark?.k===r.k&&teacher!=null)r.teacher??=teacher
   if(p.t-r.start>=windowTicks){
    learnWord(s.w,r,p.t,genes)
    delete s.mark
   }
  }
  if(!s.mark&&a.mark)s.mark={k:a.mark.k,start:p.t,food:0,danger:0,teacher}
 }
 // A short motor intention bridges gaps between pulses. It contains
 // only relative direction, elevation and time left, never a location.
 function orient(p,c,a,motor){
  if(!p.social||!p.memory||!listening(p,c)||p.social.words==='nudge'||
     a.rest||a.alarm||a.relay||a.evade||a.surfacing||a.integration.next.asleep||
     a.integration.sky.hazard||c.body.breath>.3||c.body.distress>.12||a.meal>=0)return
  const s=c.temporal.mind.social,hearing=p.signals&&!p.language.deaf
  const r=hearing&&Math.abs(a.contact?.meaning)>threshold?a.contact:a.mark
  let goal=hearing&&!a.contact?s.orient:null
  if(r){
   if(!r.direction||!(Math.abs(r.meaning)>threshold))return
   const [front,side,down]=r.direction,sign=Math.sign(r.meaning)
   if(r===a.mark&&(a.grip||c.nest.load!=null||r.range<8))return
   // Horizontal escape preserves forward speed. Food can be above or below.
   goal={bearing:Math.atan2(sign*side,sign*front),down:sign>0?down*60:0,seek:sign>0,left:sign>0?10:2*windowTicks}
   if(r===a.mark){
    goal.mark=true;goal.left=1
    if(goal.seek){goal.range=r.range;goal.down=down*r.range}
   }
  }
  if(!goal||goal.seek&&c.gut.full>=1)return
  const cmd=motor({range:60,...goal},c.yawRate,c.body.change)
  a.wordGoal=goal
  Object.assign(a,cmd)
  a.behavior=(goal.seek?'Following ':'Avoiding ')+(goal.mark?'a shell mark':'a learned call')
  delete a.choice;delete a.policy
 }
 function commit(s,c,a){
  if(a.wordGoal?.left>1){
   const yaw=a.motionCue?.yaw??c.yawRate??0
   const b=a.wordGoal.bearing-yaw
   s.orient={...a.wordGoal,bearing:Math.atan2(Math.sin(b),Math.cos(b)),left:a.wordGoal.left-1}
  }else if(s.orient)delete s.orient
 }
 return {width,code,fade,windowTicks,threshold,listening,learnWord,meaning,shape,readMark,consolidate,orient,commit}
})()
if(typeof module!=='undefined')module.exports=Communication
