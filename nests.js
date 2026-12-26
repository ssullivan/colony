'use strict'

// Shells are durable, non-food objects. Each belongs to exactly one basin
// and has a single authoritative entry, even while in a swimmer's mouth.
const Nests=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const Q=typeof module==='undefined'?Agency:require('./agency')
 const R=typeof module==='undefined'?Sequence:require('./sequence')
 const B=typeof module==='undefined'?Builder:require('./builder')
 const A=typeof module==='undefined'?Approach:require('./approach')
 const aimWeights=typeof module==='undefined'?AimWeights:require('./aim-weights')
 const U=typeof module==='undefined'?Nudge:require('./nudge')
 const C=typeof module==='undefined'?Credit:require('./credit')
 const initial=typeof module==='undefined'?CreditWeights:require('./credit-weights')
 const T=typeof module==='undefined'?Tempo:require('./tempo')
 const M=typeof module==='undefined'?ShellMemory:require('./shell-memory')
 const timed=mode=>mode==='tracks'||T.modes.includes(mode)
 const reward=mode=>timed(mode)||['reward','fixed','myopic','explore','nudge','practised','angle'].includes(mode)
 const neural=mode=>reward(mode)||['builder','blind','threshold'].includes(mode)
 const wrap=(x,w)=>x-w*Math.round(x/w)
 const clip=x=>Math.max(-1,Math.min(1,x))
 const delta=(a,b)=>[wrap(b.x-a.x,lakeWidth),wrap(b.y-a.y,720),b.z-a.z]
 const distance=(a,b)=>Math.hypot(...delta(a,b))
 const radius=15,life=150
 function mind(){
  return {load:null,trace:0,inhibit:0,attempts:0,success:0,placed:0,skips:0,
   site:null,start:null,wait:0,held:0,last:null}
 }
 function reset(m){m.trace=0;m.site=m.start=null;delete m.image;delete m.quantity}
 // A pulse follows a successful placement. This variable has no clock
 // input. The learned bias changes only when a brace is actually tried.
 function pulse(m,mode,t){
  m.start??=t
  m.trace+=.28*(1-m.trace)
  if(mode==='timer')return 1-Math.exp(-(t-m.start)/100)
  return mode==='blank'?0:m.trace
 }
 function brace(m,signal){
  return signal>=m.inhibit
 }
 function feedback(m,signal,secure){
  m.attempts++
  if(secure){
   m.success++
   m.inhibit*=.96
  }else m.inhibit=Math.min(.83,Math.max(m.inhibit,signal+.045))
 }
 // A coarse picture of the rim. Two shells in one square look like
 // one patch. A square outside close sight is unknown, never empty.
 const width=9,step=4,reach=26
 const picture=()=>Array(width*width).fill(null)
 function pixel(b,o){
  const x=Math.round((o.x-b.x)/step),y=Math.round((o.y-b.y)/step)
  return (y+4)*width+x+4
 }
 function glimpse(p,c,b,range){
  const view=picture(),r=Math.min(reach,range)
  for(let i=0;i<view.length;i++){
   const x=(i%width-4)*step,y=(Math.floor(i/width)-4)*step
   const patch={x:b.x+x,y:b.y+y,z:b.z}
   // Leave a two-dimensional margin so a partially visible square
   // cannot be mistaken for a missing shell at the edge of vision.
   if(x*x+y*y<=18**2&&visible(p,c,patch,r-3))view[i]=0
  }
  for(const o of p.nests.objects){
   if(o.held!=null||!o.settled||Math.abs(o.z-b.z)>2||distance(b,o)>radius)continue
   const k=pixel(b,o)
   if(view[k]!=null)view[k]=visible(p,c,o,r)?(p.nests.sequence&&o.stone?2:1):null
  }
  return view
 }
 function update(previous,view){
  let trace=0,lost=0,found=0,remembered=0
  const next=view.map((x,i)=>{
   const old=previous?.[i]
   if(x===0&&old===1)lost++
   if(x===1&&old===0)found++
   if(x==null&&old===1)remembered++
   const present=x??old??null
   if(present)trace+=.28*(1-trace)
   return present
  })
  // Include the tactile pulse from the shell now being pressed in.
  return {next,signal:trace+.28*(1-trace),lost,found,remembered}
 }
 function review(s,m,view,slot){
  const prior=s.mode==='map'?m.image:null
  const result=update(prior,view)
  const a=s.observations
  a.looks++;a.lost+=result.lost;a.found+=result.found
  a.recalls+=+(result.remembered>0)
  a.changed+=+(brace(m,result.signal)!==brace(m,m.trace))
  m.look={lost:result.lost,found:result.found,remembered:result.remembered,
   corrected:brace(m,result.signal)!==brace(m,m.trace)}
  if(s.mode==='map'){
   m.image=result.next
   m.image[slot]=1
  }
  return result.signal
 }
 function roll(b,o,angle){
  o.bed=null;o.settled=false
  o.roll={x:b.x+34*Math.cos(angle),y:b.y+34*Math.sin(angle),steps:24}
 }
 function enable(w,mode='pulse',wash=false,genome=null,options={}){
  if(genome)Q.unpack(genome)
  if(!neural(mode)&&!['pulse','timer','blank','map','glance','agency','sequence','instant','pilot'].includes(mode))throw Error('Unknown nest memory')
  const sequence=neural(mode)||['sequence','instant','pilot'].includes(mode)?R.train():null
  for(const p of w.basins){
   if(p.nests)continue
   const s=p.nests={mode,sites:[],objects:[],lifts:0,drops:0,placed:0,attempts:0,finished:0,skips:0,spills:0,log:[]}
   if(neural(mode)||mode==='pilot')s.kelp={searches:0,seenAgain:0,empty:0,calls:0}
   if(timed(mode))s.tempo=T.stats()
   if(mode==='tracks')s.tracks={looks:0,multiple:0,returns:0,empty:0,overflow:0,hidden:0,extra:0,corrections:0}
   if(mode==='angle'||s.tempo)s.approach={plans:0,pushPlans:0,strokes:0}
   if(mode==='nudge'||mode==='practised'||s.approach)s.motion={pushes:0,impacts:0,arrived:0,falls:0,observed:0,missed:0}
   if(reward(mode))s.learning={updates:0,changed:0,press:0,wait:0}
   if(sequence)s.sequence=structuredClone(sequence)
   if(sequence||options.materials)s.materials={grips:0,placed:0}
   if(mode==='map'||mode==='glance')s.observations={looks:0,recalls:0,changed:0,lost:0,found:0}
   if(mode==='agency'){
    s.policy={founder:genome?{format:genome.format,weights:Q.unpack(genome)}:null,type:Q.types[(p.basin.i+1+(p.state>>>0)%3)%3],state:(p.state^0xa07ee93)>>>0,trials:0,choices:0,changed:0,waits:0,heldWithout:0,heldWith:0}
    if(options.mixed&&genome)s.policy.mixed=true
    if(options.adaptive)s.policy.adaptive=true
    if(options.changing)s.policy.shiftStart=p.t
   }
   if(wash)s.wash={since:p.t,swept:0}
   for(const c of p.cells)c.nest=mind()
   for(const b of p.forest.beds){
    const i=s.sites.length
    const site={x:b.x,y:b.y,z:Math.min(98,b.top+18),until:0,loose:0,need:2+(p.state>>>0)%3}
    // Leave room for the circular shelf, including all material on it.
    if(p.ledges?.walls.some(w=>Math.abs(w.x-b.x)<68&&Math.abs(w.y-b.y)<160))continue
    if(p.ledges?.relief&&H.ledges.relief.resolve(p.ledges.relief,{...site},47))continue
    if(s.sites.some(o=>distance(o,site)<100))continue
    s.sites.push(site)
    for(let j=0;j<7;j++){
     const a=i+j*2*Math.PI/7,r=30+(j%3)*4
     s.objects.push({x:b.x+r*Math.cos(a),y:b.y+r*Math.sin(a),z:site.z,
      held:null,bed:null,settled:true,vz:0})
     if(s.materials&&j%2===1)s.objects.at(-1).stone=true
    }
   }
   if(s.policy)for(const [j,o] of s.objects.entries())o.size=.68+.58*(Math.sin((j+1)*716.3)+1)/2
  }
  return w
 }
 function log(p,c,what){
  const a=p.nests.log
  a.unshift({t:p.t,id:c.id,what})
  if(a.length>10)a.pop()
 }
 function visible(p,c,o,r){
  const [x,y,z]=delta(c,o),d=x*x+y*y
  return d+z*z<=r*r&&!H.blocked(c,x,y,d,z,p.ledges)
 }
 function lip(p,c){
  const pitch=c.pitch||0,size=(c.age<180?.81:1.03)*(1+.24*c.g[0])
  const reach=13*size*Math.cos(pitch)
  for(let f=1;f>0;f-=.25){
   const o={x:(c.x+f*reach*Math.cos(c.a)+lakeWidth)%lakeWidth,y:(c.y+f*reach*Math.sin(c.a)+720)%720,
    z:Math.max(3,Math.min(177,c.z+f*13*size*Math.sin(pitch)/3))}
   if(H.clear(o,3)&&visible(p,c,o,22)&&(!p.ledges||!H.ledges.resolve(p.ledges,o,3)))return o
  }
  return {x:c.x,y:c.y,z:c.z}
 }
 function cover(p,c){
  return p.nests.sites.some(b=>b.until>p.t&&distance(c,b)<=20)
 }
 function load(p,c,index){
  const o=p.nests.objects[index],m=c.nest
  if(!o||o.held!=null||o.roll||o.slide||o.bed!=null||m.load!=null||distance(lip(p,c),o)>9||!visible(p,c,o,24))return false
  o.held=c.id;o.settled=false;o.vz=0
  if(p.nests.free){delete o.author;delete o.at}
  m.load=index;m.held=0
  Object.assign(o,lip(p,c))
  if(p.nests.policy){
   // A tactile unit calibrates the image of a single shell at the lip.
   const q=m.cause??=Q.mind(Math.imul(383291,c.id)^0x71bf652d,p.nests.policy.founder,p.nests.policy.adaptive)
   const image=Q.retina()
   Q.disc(image,40+.5*Math.sin(c.a),40+.5*Math.cos(c.a),5*o.size)
   Q.touch(q.eye,image)
  }
  p.nests.lifts++
  if(o.stone)p.nests.materials.grips++
  log(p,c,o.stone?'picked up a pebble':'picked up a shell')
  return true
 }
 function agency(p,c,b,i,range){
  const s=p.nests,a=s.policy,m=c.nest,q=m.cause
  const image=Q.retina()
  for(const o of s.objects){
   if(o.held!=null||!o.settled||Math.abs(o.z-b.z)>2||distance(b,o)>radius)continue
   if(visible(p,c,o,Math.min(reach,range)))Q.disc(image,40+2*(o.x-b.x),40+2*(o.y-b.y),5*o.size)
  }
  const amount=Q.estimate(q.eye,image)
  const decision=Q.decide(q,true,amount)
  // Only the world can resolve the structure, after the action.
  const weather=Q.draw(a)
  const shifts=a.shiftStart==null?0:Math.floor((p.t-a.shiftStart)/360)
  const type=Q.types[(Q.types.indexOf(a.type)+shifts)%Q.types.length]
  const secure=s.objects.filter(x=>x.bed===i).length>=b.need&&Q.hold(type,decision.press,weather)
  const prior=Q.prefer(q)
  Q.outcome(q,decision,secure)
  if(decision.trial)a.trials++
  else{
   a.choices++
   if(decision.press!==prior)a.changed++
  }
  if(decision.press){
   m.attempts++;s.attempts++;c.e-=.32
   if(secure)a.heldWith++
  }else{
   m.skips++;s.skips++;a.waits++
   if(secure)a.heldWithout++
  }
  m.last=(decision.press?'Pressed':'Waited')+(secure?' · rim held':' · loose rim')
  log(p,c,(decision.press?'pressed':'waited')+(secure?' and the rim held':' and the rim slipped'))
  if(secure){
   m.success++;s.finished++;b.until=p.t+life
   reset(m);delete m.shelf;m.wait=45
  }else if(decision.press)m.wait=6
  return amount
 }
 function release(p,c,spill=false,range=reach){
  const s=p.nests,m=c.nest
  if(m.load==null)return
  const o=s.objects[m.load]
  if(o.held!==c.id)throw Error('Shell ownership mismatch')
  Object.assign(o,lip(p,c))
  m.load=o.held=null
  o.vz=0;o.settled=false
  s.drops++
  if(spill){s.spills++;log(p,c,'let go');return}
  if(s.free){
   // Observer metadata never appears in visual features.
   o.author=c.id;o.at=p.t
   log(p,c,'released a loose shell')
   return
  }
  const i=s.sites.findIndex(b=>b.until<=p.t&&distance(b,o)<=radius)
  if(i<0){log(p,c,'dropped a shell');return}
  const b=s.sites[i]
  // A shell pressed into the woven rim stays there. The structure alone
  // knows how many shells are supporting it, including a neighbour's work.
  const view=!s.tracks&&(s.observations||s.sequence)?glimpse(p,c,b,range):null
  o.bed=i;o.settled=true;o.z=b.z;b.loose=p.t+450
  const same=m.site===i
  if(!same){reset(m);m.site=i}
  m.placed++;s.placed++
  if(o.stone)s.materials.placed++
  if(s.policy)return agency(p,c,b,i,range)
  const own=pulse(m,s.mode,p.t)
  let signal=own
  if(s.tracks){
   const anchor=relative(c,c,b)
   if(!M.same(m.shelf,anchor)||p.memory===false)m.shelf={anchor,slots:[]}
   const seen=M.paint(m.shelf.slots.filter(o=>!o.age),true)
   const image=M.paint(m.shelf.slots,true)
   const visible=Q.estimate(s.sequence.eye,seen)
   const amount=R.step(s.sequence,0,true,Q.retina(),image)
   m.quantity=amount
   m.recall={prior:Q.estimate(s.sequence.eye,image),visible,amount}
   s.tracks.corrections+=+(Math.round(amount)!==Math.round(R.step(s.sequence,0,true,Q.retina(),seen)))
   M.place(m.shelf,{...relative(c,b,o),stone:o.stone})
   signal=1-.72**amount
  }else if(s.sequence){
   const amount=R.revisit(s.sequence,m,view,pixel(b,o),o.stone?2:1,s.mode==='instant')
   // Reuse the same learned brace threshold as the delivery baseline.
   signal=1-.72**amount
  }else if(view)signal=review(s,m,view,pixel(b,o))
  const learned=m.builder&&s.mode!=='threshold'
  const alpha=s.mode==='fixed'?0:C.rate
  let attempt
  if(s.learning){
   const q=m.credit??=C.hatch(initial)
   if(s.mode==='explore')q.curiosity??=C.curiosity(c.id)
   const before=q.updates
   attempt=C.decide(q,m.quantity,p.t,same&&s.mode!=='myopic',initial,alpha)
   s.learning.updates+=q.updates-before
   s.learning.changed+=+q.last.changed
   s.learning[attempt?'press':'wait']++
  }else attempt=learned?B.hold(m.builder,m.quantity)>=.5:brace(m,signal)
  if(!attempt){
   if(s.learning)C.observe(m.credit,false,alpha)
   m.skips++;s.skips++;m.last='Collect again'
   log(p,c,'added a shell and kept building')
   return signal
  }
  const secure=s.objects.filter(x=>x.bed===i).length>=b.need
  if(learned||s.learning){
   if(s.learning){
    const before=m.credit.updates
    C.observe(m.credit,secure,alpha)
    s.learning.updates+=m.credit.updates-before
   }else B.learn(m.builder,m.quantity,secure)
   m.attempts++;m.success+=+secure
  }else feedback(m,signal,secure)
  if(s.mode==='blank')m.inhibit=0
  s.attempts++;c.e-=.32
  if(secure){
   b.until=p.t+life;s.finished++
   m.last='The rim held';log(p,c,'braced a shelter')
   reset(m);delete m.shelf;m.wait=45
  }else{
   m.last='The rim slipped';log(p,c,'tested a loose rim')
   m.wait=6
  }
  return signal
 }
 function leave(p,c){
  if(!c.nest)return
  release(p,c,true);reset(c.nest);delete c.nest.shelf
  delete c.nest.pen;delete c.nest.layoutTrace;delete c.nest.impulse
  if(c.nest.builder){c.nest.builder.focus=null;delete c.nest.builder.path}
  if(c.nest.tempo?.active){
   c.nest.tempo.active=null
   p.nests.tempo.censored++
  }
  if(c.nest.touch){
   c.nest.touch.watch=null
   c.nest.touch.carry=null
  }
 }
 function tick(p){
  const s=p.nests
  for(const [i,b] of s.sites.entries()){
   // A surge rolls one exposed piece out of an unbraced rim. No
   // notification or memory reset reaches a swimmer away from it.
   if(s.wash&&!b.until&&b.loose>p.t&&(p.t-s.wash.since+37*i)%180===0){
    const loose=s.objects.find(o=>o.bed===i)
    if(loose){roll(b,loose,i*2.4+p.t*.07);s.wash.swept++}
   }
   if((b.until||b.loose)!==p.t)continue
   b.until=b.loose=0
   // When the woven shelf gives way, its pieces roll back outwards.
   for(const [j,o] of s.objects.entries())if(o.bed===i)roll(b,o,j*2.4)
   // Retain the old v56 reset rule only in legacy, still-water modes.
   if(!s.observations&&!s.wash&&!s.policy&&!s.sequence)for(const c of p.cells)if(c.nest.site===i)reset(c.nest)
  }
  if(s.motion)U.advance(s,p.t,radius)
  for(const o of s.objects){
   if(o.held!=null||o.settled||o.slide)continue
   if(o.roll){
    const r=o.roll
    o.x+=(r.x-o.x)/r.steps;o.y+=(r.y-o.y)/r.steps
    if(!--r.steps){o.settled=true;delete o.roll}
    continue
   }
   // Loose pieces sink until they meet a shelf, ledge, reef or floor.
   const z=o.z
   o.vz=Math.min(o.stone?2.6:2,o.vz+(o.stone?.35:.2))
   o.z=Math.min(177,z+o.vz)
   for(const b of s.sites)if(z<=b.z&&o.z>=b.z&&Math.hypot(b.x-o.x,b.y-o.y)<46){
    o.z=b.z;o.settled=true
   }
   if(!H.clear(o,3)){o.z=z;o.settled=true}
   if(o.z===177||p.ledges&&H.ledges.resolve(p.ledges,o,3))o.settled=true
  }
 }
 // An apron of kelp covers loose material. Close inspection underneath
 // it resolves a piece again. The same mask applies to empty locations.
 function shaded(p,c,b,o){
  return distance(c,o)>21&&B.covered(p.t,o.x-b.x,o.y-b.y)
 }
 // Express a glimpse in the swimmer's axes, relative to a visible rim.
 function relative(c,b,o){
  const [x,y,z]=delta(b,o),u=Math.cos(c.a),v=Math.sin(c.a)
  const round=x=>2*Math.round(x/2)
  return {front:round(x*u+y*v),side:round(y*u-x*v),down:round(z)}
 }
 function scan(p,c,range,limit=M.capacity){
  let b
  for(const site of p.nests.sites){
   if(site.until<=p.t&&visible(p,c,site,range)&&(!b||distance(c,site)<distance(c,b)))b=site
  }
  if(!b)return null
  const anchor=relative(c,c,b),old=p.memory===false?null:c.nest.shelf
  const u=Math.cos(c.a),v=Math.sin(c.a)
  const project=o=>({x:b.x+u*o.front-v*o.side,y:b.y+v*o.front+u*o.side,z:b.z+o.down})
  const open=(o,inside)=>visible(p,c,o,inside?Math.min(reach,range):range)&&(inside||!shaded(p,c,b,o))
  const view=[]
  for(const o of p.nests.objects){
   if(o.held!=null||o.roll||o.slide||!o.settled||distance(b,o)>48)continue
   const inside=o.bed!=null
   if(open(o,inside))view.push({...relative(c,b,o),stone:!!o.stone,inside})
  }
  // Query visibility at the prediction even when the real piece is gone.
  const clear=M.same(old,anchor)?old.slots.map(o=>open(project(o),o.inside)):[]
  const result=M.look(old,anchor,view,clear,limit)
  const hidden=result.state.slots.filter(o=>o.age&&!o.miss&&!o.inside)
   .map(o=>({...project(o),stone:o.stone,age:o.age}))
  return {...result,hidden,view,clear}
 }
 function builderPlan(p,c,a,range){
  const m=c.nest,s=p.nests,loaded=m.load!=null
  const brain=m.builder,focus=brain?.focus,eye=lip(p,c)
  const candidates=[],handles=[]
  function observe(o,rim,stone,index,age=0){
   const [x,y,z]=delta(c,o),theta=Math.atan2(y,x)-c.a
   candidates.push({x,y,z,rim,stone,age,angle:Math.atan2(Math.sin(theta),Math.cos(theta)),
    d:Math.hypot(x,y,z),mouth:distance(eye,o),vz:c.vz,confidence:Math.exp(-age/30)})
   handles.push(index)
  }
  const expected=focus&&{x:(c.x+focus.x+lakeWidth)%lakeWidth,y:(c.y+focus.y+720)%720,z:c.z+focus.z}
  let obscured=!!expected
  for(const b of s.sites){
   if(b.until>p.t||!visible(p,c,b,range))continue
   observe(b,true,false,null)
   if(expected&&distance(b,expected)<=48&&visible(p,c,expected,range)&&!shaded(p,c,b,expected))obscured=false
   for(const [j,o] of s.objects.entries()){
    if(o.bed!=null||o.held!=null||o.roll||o.slide||distance(o,b)>48||!visible(p,c,o,range)||shaded(p,c,b,o))continue
    observe(o,false,!!o.stone,j)
   }
  }
  const result=B.recall(focus,candidates,obscured,s.mode==='blind')
  const tracks=s.tracks&&scan(p,c,range)
  if(tracks)for(const x of tracks.hidden)observe(x,false,x.stone,null,x.age)
  if(!s.tracks&&result.hidden)observe(expected,false,focus.stone,null,result.hidden.age)
  const output=B.choose(candidates,loaded,brain?.calibration)
  const o=output&&candidates[output.i]
  a.builder={focus:o&&!o.rim?{x:o.x,y:o.y,z:o.z,stone:o.stone,age:o.age}:null,
   output,seenAgain:!!result.seenAgain,empty:!!result.empty}
  if(tracks)a.builder.tracks={state:tracks.state,returns:tracks.returns,empty:tracks.empty,
   overflow:tracks.overflow,multiple:tracks.hidden.length>=2,
   extra:!!o?.age&&(!focus||focus.stone!==o.stone||Math.hypot(o.x-focus.x,o.y-focus.y,o.z-focus.z)>6)}
  if(!o)return
  // Score the option to go around the target before reaching it. Keep
  // the intention for a matching percept. Never retain an object handle.
  if(s.approach&&!loaded&&!o.rim){
   const prior=brain?.path
   const match=focus&&focus.stone===o.stone&&Math.hypot(focus.x-o.x,focus.y-o.y,focus.z-o.z)<4
   if(prior&&match)a.builder.path=prior
   if(!o.age){
    const rim=candidates.find(r=>r.rim&&Math.hypot(r.x-o.x,r.y-o.y,r.z-o.z)<=48)
    if(rim){
     const dx=rim.x-o.x,dy=rim.y-o.y,align=Math.atan2(dy,dx)-c.a
     if(!a.builder.path){
      const temp=m.touch?{bits:m.touch.bits,w:m.touch.w}:U.hatch(c.id)
      if(!m.touch)temp.w[1]=aimWeights.push
      const cue=U.cue(align,o.stone,Math.hypot(dx,dy))
      if(s.tempo){
       const x=T.encode(cue,o.mouth,o.z)
       a.builder.decision=T.decide(m.tempo??T.hatch(),x,temp,s.tracks?'tempo':s.mode)
       a.builder.path={cue,push:a.builder.decision.push}
      }else a.builder.path={cue,push:U.choose(temp,cue)}
      a.builder.nextBits=temp.bits
     }
     if(a.builder.path.push){
      const speed=c.hydro?.eye?.forward??(c.body.vx*Math.cos(c.a)+c.body.vy*Math.sin(c.a))
      const motor=A.act(aimWeights.motor,o.angle,align,o.d,o.mouth,c.yawRate,speed,o.stone)
      Object.assign(output,motor)
      a.builder.aiming=true
     }
    }
   }
  }
  a.turn=output.turn;a.thrust=output.thrust;a.dive=output.dive
  if(output.grip>=0&&!o.age&&(!a.builder.aiming||o.mouth<=9)){
   if(o.rim&&loaded)a.grip={drop:true}
   if(!o.rim&&!loaded)a.grip={lift:handles[output.i]}
  }
 }
 function plan(p,c,a,danger){
  const m=c.nest,s=p.nests,loaded=m.load!=null
  if(loaded)a.meal=-1
  if(c.hunter||a.integration?.next.asleep||a.integration?.sky.hazard||
     danger?.dist<72||a.surfacing||a.evade||a.hurt?.severity>.4||c.body.breath>.55||
     c.body.hunger>.77||m.held>96){
   if(loaded)a.grip={spill:true}
   return
  }
  if(!loaded&&(m.wait||a.meal>=0||c.body.hunger>.62||m.touch?.watch))return
  const range=Math.min(95,a.range)
  if(neural(s.mode))return builderPlan(p,c,a,range)
  let target,best=range,which
  // Only resolved, unoccluded sites and material can guide the approach.
  for(const [i,b] of s.sites.entries()){
   if(b.until>p.t||!visible(p,c,b,range))continue
   if(loaded){
    const d=distance(c,b)
    if(d<best){best=d;target=b}
   }else{
    for(const [j,o] of s.objects.entries()){
     if(o.bed!=null||o.held!=null||o.roll||Math.abs(o.x-b.x)>48||Math.abs(o.y-b.y)>48||distance(o,b)>48)continue
     const d=distance(c,o)
     if(d<best&&visible(p,c,o,range)&&(!s.kelp||!shaded(p,c,b,o))){target=o;best=d;which=j}
    }
   }
  }
  if(!target)return
  const [x,y,z]=delta(c,target),angle=Math.atan2(y,x)-c.a
  const turn=Math.atan2(Math.sin(angle),Math.cos(angle))
  a.turn=clip(turn*2.8)
  a.thrust=Math.abs(turn)>1?.09:Math.min(.94,Math.max(.16,(best-9)/16))
  a.dive=clip(z*.27-c.vz*.35)
  if(distance(lip(p,c),target)<(loaded?radius:9))a.grip=loaded?{drop:true}:{lift:which}
 }
 function observePush(p,c,range){
  const s=p.nests,m=c.nest.touch,f=m.watch
  const seen=[]
  for(const o of s.objects){
   if(o.held!=null||!visible(p,c,o,Math.min(range,60)))continue
   const [x,y,z]=delta(c,o)
   if(Math.abs(x-f.x)>10||Math.abs(y-f.y)>10)continue
   const site=s.sites.find(b=>distance(b,o)<=U.edge)
   if(!site||!visible(p,c,site,range))continue
   const inside=distance(site,o)<=radius
   if(!inside&&shaded(p,c,site,o))continue
   seen.push({x,y,z,stone:!!o.stone,inside})
  }
  const before=m.lessons
  U.track(m,seen)
  if(!m.watch){
   if(before<m.lessons)s.motion.observed++
   else s.motion.missed++
  }
 }
 function manipulate(p,c,a){
  const s=p.nests,m=c.nest,o=s.objects[a.grip.lift]
  const site=o&&s.sites.find(b=>b.until<=p.t&&distance(b,o)<=U.edge&&visible(p,c,b,a.range))
  if(!site||o.slide||o.roll||!o.settled||o.bed!=null||o.held!=null||m.load!=null||
    distance(lip(p,c),o)>9||!visible(p,c,o,Math.min(a.range,24))||shaded(p,c,site,o))return false
  if(!m.touch){
   m.touch=U.hatch(c.id)
   if(s.mode==='practised')m.touch.w[1]=(typeof module==='undefined'?PushWeights:require('./push-weights')).slice()
  }
  const mind=m.touch,[dx,dy]=delta(o,site)
  const plan=a.builder?.path
  const cue=plan?.cue??U.cue(Math.atan2(dy,dx)-c.a,!!o.stone,Math.hypot(dx,dy))
  if(!(plan?.push??U.choose(mind,cue))){
   if(load(p,c,a.grip.lift)){mind.carry={cue,spent:0};return true}
   return false
  }
  const [x,y,z]=delta(c,o)
  U.strike(o,c.a,a.thrust)
  mind.watch={cue,x,y,z,stone:!!o.stone,vx:0,vy:0,age:0}
  s.motion.pushes++;c.e-=U.cost
  m.last=o.stone?'Nudged a pebble':'Nudged a shell'
  log(p,c,o.stone?'nudged a pebble':'nudged a shell')
  return true
 }
 function actuate(p,c,a){
  const m=c.nest,s=p.nests,{grip,release:drop,nudge}=a.actuators
  if(m.load!=null){
   if(!a.rest&&drop>0)release(p,c,!s.free)
   else{
    m.held++
    const heavy=s.objects[m.load].stone
    c.e-=heavy?.019:.014
    a.stride=heavy?.71:.78
   }
   return
  }
  if(a.rest||Math.max(grip,nudge)<=0)return
  const tip=lip(p,c)
  let best=9,index=-1
  for(const [i,o] of s.objects.entries()){
   const d=distance(tip,o)
   if(d<=best&&o.held==null&&o.bed==null&&!o.slide&&!o.roll&&visible(p,c,o,24)){index=i;best=d}
  }
  if(index<0)return
  if(grip>=nudge)load(p,c,index)
  else{
   s.motion??={pushes:0,impacts:0,falls:0,arrived:0}
   U.strike(s.objects[index],c.a,nudge)
   s.motion.pushes++;c.e-=U.cost
  }
 }
 function commit(p,c,a){
  if(a.actuators)return actuate(p,c,a)
  const m=c.nest
  if(p.memory===false)delete m.shelf
  if(a.builder?.tracks){
   const t=a.builder.tracks,r=p.nests.tracks
   m.shelf={anchor:t.state.anchor,slots:t.state.slots.slice()}
   r.looks++;r.multiple+=+t.multiple;r.extra+=+t.extra
   r.hidden+=+!!a.builder.focus?.age
   for(const k of ['returns','empty','overflow'])r[k]+=t[k]
  }
  if(m.wait)m.wait--
  const clock=p.nests.tempo
  if(clock&&(m.tempo||a.builder?.decision))T.step(m.tempo??=T.hatch(),clock,a.builder)
  if(a.builder){
   const brain=m.builder??=B.hatch(),k=p.nests.kelp
   brain.focus=a.builder.focus;brain.last=a.builder.output
   if(p.nests.approach){
    const sys=p.nests.approach
    brain.path=a.builder.path??null
    if(a.builder.nextBits!=null){
     if(!m.touch){
      m.touch=U.hatch(c.id);m.touch.w[1]=aimWeights.push.slice()
     }
     m.touch.bits=a.builder.nextBits
     sys.plans++;sys.pushPlans+=+brain.path.push
    }
    if(a.builder.aiming)sys.strokes++
   }
   k.calls++
   if(brain.focus?.age){brain.searches++;k.searches++}
   if(a.builder.seenAgain){brain.seenAgain++;k.seenAgain++}
   if(a.builder.empty){brain.empty++;k.empty++}
  }else if(m.builder)m.builder.focus=null
  if(m.touch?.watch)observePush(p,c,a.range)
  let pushed=false
  if(a.grip?.spill)release(p,c,true)
  else if(a.grip?.drop)a.placement=release(p,c,false,a.range)
  else if(a.grip?.lift!=null){
   if(p.nests.motion){
    if(!m.touch?.watch)pushed=manipulate(p,c,a)&&m.load==null
   }else load(p,c,a.grip.lift)
  }
  if(m.touch?.carry&&m.load==null){
   const {cue,spent}=m.touch.carry
   U.learn(m.touch,cue,false,a.placement!=null,spent)
   m.touch.carry=null
  }
  if(clock&&m.tempo)T.observe(m.tempo,clock,m.touch)
  if(m.builder?.focus||m.touch?.watch)m.origin=c.hydro?.eye?[]:[c.x,c.y,c.z]
  if(a.builder&&a.grip){
   const ok=a.grip.drop?a.placement!=null:pushed||m.load!=null
   m.builder.calibration=Math.max(-.2,Math.min(.2,m.builder.calibration+(ok?.003:-.04)))
   if(ok&&m.shelf&&a.builder.focus&&a.grip.lift!=null){
    const f=a.builder.focus,u=Math.cos(c.a),v=Math.sin(c.a),b=m.shelf.anchor
    M.take(m.shelf,{front:f.x*u+f.y*v-b.front,side:f.y*u-f.x*v-b.side,down:f.z-b.down,stone:f.stone})
   }
   if(ok)m.builder.focus=null
  }
  if(m.load!=null){
   const stone=p.nests.objects[m.load].stone
   const cost=stone?.019:.014
   if(m.touch?.carry)m.touch.carry.spent+=cost
   m.held++;c.e-=cost
   a.stride=(a.stride??1)*(stone?.71:.78)
  }else m.held=0
 }
 function follow(p,c){
  const m=c.nest
  if(m.shelf){
   m.shelf=p.memory===false?null:M.advance(m.shelf,c.yawRate||0,c.hydro?.eye??{forward:0,side:0,down:0})
  }
  if(m.origin){
   const [x,y,z]=m.origin,f=m.builder?.focus
   const eye=c.hydro?.eye,u=Math.cos(c.a),v=Math.sin(c.a)
   const dx=eye?eye.forward*u-eye.side*v:wrap(c.x-x,lakeWidth)
   const dy=eye?eye.forward*v+eye.side*u:wrap(c.y-y,720)
   const dz=eye?.down??(c.z-z)
   for(const record of [f,m.touch?.watch])if(record){
    record.x-=dx;record.y-=dy;record.z-=dz
   }
   delete m.origin
  }
  if(c.nest.load!=null)Object.assign(p.nests.objects[c.nest.load],lip(p,c))
 }
 return {visible,relative,scan,enable,mind,pulse,brace,feedback,reset,lip,cover,load,release,leave,tick,plan,commit,follow,life,radius,glimpse,update,pixel,reach}
})()
if(typeof module!=='undefined')module.exports=Nests
