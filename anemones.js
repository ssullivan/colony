'use strict'

// A local cue predicts the next touch. The hidden polarity is consulted
// only by contact physics. No outcome, site ID or position goes to memory.
const Anemones=(()=>{
 const D=typeof module==='undefined'?Dialect:require('./dialect')
 const Q=typeof module==='undefined'?Inquiry:require('./inquiry')
 const M=typeof module==='undefined'?Markings:require('./markings')
 const R=typeof module==='undefined'?Turnover:require('./turnover')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const A=typeof module==='undefined'?Associations:require('./associations')
 const P=typeof module==='undefined'?Pain:require('./pain')
 const G=typeof module==='undefined'?Pursuit:require('./pursuit')
 const names=['Rose','Honey','Ice','Violet']
 const colors=[[1,.36,.48],[1,.78,.24],[.3,.9,1],[.76,.58,1]]
 const modes={learn:'Remember touches',...R.modes,naive:'Approach all',passive:'Swim past'}
 const wrap=(x,d)=>x-d*Math.round(x/d)
 // Fixed colonies can only change their open/closed state. A 120-unit
 // tile and its eight neighbors cover the largest visual search, even
 // across a seam. Append in original order to preserve exact tie breaks.
 const tiles=new WeakMap()
 function nearby(beds,c){
  if(beds.length<48)return beds
  let grid=tiles.get(beds)
  if(!grid){
   grid=Array.from({length:48},()=>[])
   for(const b of beds){
    const x=Math.floor(b.x/120),y=Math.floor(b.y/120)
    for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++)
     grid[((j+6)%6)*8+(i+8)%8].push(b)
   }
   tiles.set(beds,grid)
  }
  return grid[(Math.floor(c.y/120)+6)%6*8+(Math.floor(c.x/120)+8)%8]
 }
 function random(key){
  let s=2166136261
  for(const ch of key)s=Math.imul(s^ch.charCodeAt(0),16777619)
  return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
 }
 function hatch(c){
  c.anemone={context:A.hatch(),visits:0,stings:0,turns:0,declines:0}
 }
 function enable(w,mode='learn',density=240){
  if(!Object.hasOwn(modes,mode))throw Error('Unknown anemone mode')
  if(!Number.isInteger(density)||density<1||density>480)throw Error('Invalid colony count')
  const seed=w.basins[0].seed
  const draw=random('nettles/'+seed)
  const pair=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]][Math.floor(draw()*6)]
  for(const p of w.basins){
   if(!p.pain||!p.pursuit)throw Error('Enable combined steering and body map first')
   if(p.anemones){
    p.anemones.mode=mode
    if(mode!=='faces'){delete p.anemones.mirror;delete p.anemones.follow;delete p.anemones.fins}
    continue
   }
   const rand=random('polyp/'+p.seed),beds=[]
   for(let i=0;beds.length<density;i++){
    if(i>density*100)throw Error('No room in this basin')
    const o={x:960*rand(),y:720*rand(),z:25+110*rand(),kind:beds.length%4,shut:0}
    if(!H.clear({...o,z:o.z+9},10)||H.ledges.resolve(p.ledges,o,10))continue
    if(beds.some(b=>wrap(o.x-b.x,960)**2+wrap(o.y-b.y,720)**2+(o.z-b.z)**2<26**2))continue
    beds.push(o)
   }
   p.anemones={mode,since:p.t,sting:pair.slice(),beds,visits:0,stings:0}
   for(const c of p.cells)hatch(c)
  }
  return w
 }
 // Visible pigment and a short-range chemical blend. Each morph contributes
 // a characteristic color channel above the local background. It stays
 // recognizable from sight in a blind-nose control.
 function features(c,kind,blind){
  const x=A.features(c,null,blind)
  x.shape=kind
  x.smell=names.map((_,i)=>.6*+(kind===i)+.4*(x.smell?.[i]||0))
  return x
 }
 function recall(context,x){
  const r=A.predict(context,x,null,'mix')
  // Only the two applicable experts vote. Surface proximity carries
  // no information about the pigment of a suspended colony.
  const w=r.gate[1]/(r.gate[1]+r.gate[2])
  const odor=Math.max(...r.votes[1]),episode=Math.max(...r.votes[2])
  return {odor,episode,w,risk:w*odor+(1-w)*episode}
 }
 function forecast(mode,context,x){
  const base=recall(context,x).risk
  return R.modes[mode]?R.score(context,x.shape,base):base
 }
 function plan(p,c,a){
  const sys=p.anemones
  if(c.hunter||a.meal>=0||a.victim||a.rest||a.evade||a.alarm||a.relay||a.surfacing||a.contact?.ascent||
   a.integration.sky.hazard||a.integration.next.asleep||c.body.breath>.3||c.body.distress>.12||
   sys.mode==='passive')return
  let radius=Math.min(120,a.range+40)
  const query=sys.fins?.inquiry&&Q.open(p,c,a)
  const scan=query?Math.min(radius,96):0,views=query?[]:null
  for(const t of a.targets)if(!t.cue&&!t.route)radius=Math.min(radius,t.dist)
  let best
  for(const o of nearby(sys.beds,c)){
   if(o.shut>p.t)continue
   const dx=wrap(o.x-c.x,960)
   if(Math.abs(dx)>=Math.max(radius,scan))continue
   const dy=wrap(o.y-c.y,720),dz=o.z-c.z,d=dx*dx+dy*dy,d2=d+dz*dz
   if(d2>=Math.max(radius*radius,scan*scan)||H.blocked(c,dx,dy,d,dz,p.ledges))continue
   const x=features(c,o.kind,p.plumes.mode==='blind')
   const risk=sys.mode!=='naive'&&p.memory&&p.forecast&&p.pain.mode==='local'?forecast(sys.mode,c.anemone.context,x):0
   const u=Math.cos(c.a),v=Math.sin(c.a)
   if(query&&d2<scan*scan)views.push({kind:o.kind,risk,...G.view({dist:Math.sqrt(d2),side:dy*u-dx*v,front:dx*u+dy*v,z:dz})})
   if(d2>=radius*radius)continue
   if(risk>.18){a.declined=true;continue}
   radius=Math.sqrt(d2)
   best={kind:o.kind,risk,...G.view({dist:radius,side:dy*u-dx*v,front:dx*u+dy*v,z:dz})}
  }
  if(query){
   const target=Q.select(query,views)
   if(target){best=target;a.inquiry={...query,target:best.kind}}
  }
  if(!best)return
  a.polyp=best
  Object.assign(a,G.motor(best,c.yawRate,c.body.change))
  a.behavior=a.inquiry?'Checking a warning':'Visiting an anemone'
  delete a.policy;delete a.choice;delete a.pursuit;delete a.orient
 }
 function contact(p,c,a){
  if(c.hunter)return
  const m=c.anemone,sys=p.anemones
  if(!p.memory&&(m.context.samples[0]||m.context.recent||m.context.mirror||m.context.dialect))m.context=A.hatch()
  const q=sys.fins?.inquiry&&Q.commit(c,a)
  if(a.polyp)m.turns++
  if(a.declined)m.declines++
  for(const o of nearby(sys.beds,c)){
   if(o.shut>p.t)continue
   const dx=wrap(o.x-c.x,960)
   if(Math.abs(dx)>13)continue
   const dy=wrap(o.y-c.y,720),dz=o.z-c.z,d=dx*dx+dy*dy
   if(d+dz*dz>169||H.blocked(c,dx,dy,d,dz,p.ledges))continue
   const r=A.predict(m.context,features(c,o.kind,p.plumes.mode==='blind'),null,'mix')
   const before=c.pain.levels.slice(0,6)
   o.shut=p.t+120
   m.visits++;sys.visits++
   const tap=q&&q.mode!=='visit'&&q.target===o.kind
   if(tap){
    c.e-=Q.fee
    m.taps=(m.taps||0)+1
    m.probe={age:c.age+1,side:Math.sign(dy*Math.cos(c.a)-dx*Math.sin(c.a))||1}
   }
   if(sys.sting.includes(o.kind)){
    if(tap)m.tapStings=(m.tapStings||0)+1
    else c.e-=10
    P.strike(c,dx,dy,dz||(!dx&&!dy?1:0),tap?Q.force:2.3)
    m.stings++;sys.stings++
   }else if(!tap)c.e+=10
   let lesson=null
   if(p.memory&&p.forecast&&p.reinforce&&!p.frozen&&!a.integration.next.asleep&&p.pain.mode==='local'){
    const delta=before.map((v,j)=>Math.max(0,c.pain.levels[j]-v))
    const fast=R.modes[sys.mode]&&Math.max(...before)<.55
    const base=fast?recall(m.context,r.x).risk:0
    A.learn(m.context,r,delta)
    if(fast){
     const pulse=Math.max(...delta)
     lesson=pulse
     if(sys.mirror)(m.checked??=[])[r.x.shape]=c.age+1
     if(M.modes[sys.mode])M.check(m.context,r.x.shape,pulse,c.age+1)
     R.update(m.context,r.x.shape,base,pulse,false,recall(m.context,r.x).risk)
    }
   }
   if(sys.fins?.inquiry)Q.end(c,q,o.kind,lesson)
   if(sys.fins&&lesson!=null)D.touch(m.context,o.kind,lesson,c.age+1)
   return
  }
 }
 return {names,colors,modes,hatch,enable,features,recall,forecast,plan,contact}
})()
if(typeof module!=='undefined')module.exports=Anemones
