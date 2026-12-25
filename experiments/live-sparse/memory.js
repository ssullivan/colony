'use strict'

// Live associative readouts for Combined and the detached comparison. Each grazer keeps its own
// baselines and corrections. No coordinates, identities or food values.
const AssociationMemory=(()=>{
 const browser=typeof module==='undefined'
 const F=browser?Fanout:require('../../fanout')
 const P=browser?SparseProjection:require('../shared-sparse/projection')
 const S=browser?Social:require('../../social')
 const labels=['Hunter in range','Reef collision','Skin discomfort','Food swallowed',
  'Meal after call','Danger after call','Caller reward']
 const clamp=x=>Math.max(0,Math.min(1,x))
 const blank=()=>labels.map(()=>0)
 function cues(c,a){
  const x=F.inputs(c,a.fan).slice(0,24),r=a.contact,tree=a.view?.[0]
  x.push(Math.tanh((tree?.front??0)/64),Math.tanh((tree?.side??0)/64))
  const food=a.targets?.find(t=>!t.route&&!t.cue)
  x.push(...(a.hurt?.levels.slice(0,6)??[0,0,0,0,0,0]),+a.integration.sky.hazard,
   a.turn,a.thrust,a.dive,food?.strength??0)
  for(let i=0;i<6;i++)x.push(i===r?.k?r.level:0)
  x.push(r?.bearing??0,+(!!r?.known),r?.value??0,a.polyp?.risk??0,a.vibration?.signal??0)
  return x
 }
 function read(row,code){
  let v=0
  for(const i of code)v+=row[i]
  return v/code.length
 }
 // Only the projector and scratch buffers are disposable. Wiring is
 // inherited. Learned rows and unfinished observations travel with the fish.
 const projections=new WeakMap()
 function project(b,wires,x){
  let fn=projections.get(b)
  if(!fn){
   fn=P.projector(b.n===512?wires:P.expand(wires),b.n===512?26:104)
   projections.set(b,fn)
  }
  return Array.from(fn(x))
 }
 function learner(n){
  if(n!==512&&n!==2048)throw RangeError('Choose 512 or 2048 cells')
  return {n,fit:blank().fill(.01),power:blank().fill(.04),rows:labels.map(()=>Array(n).fill(0))}
 }
 function mind(widths){
  return {brains:widths.map(learner),count:blank(),bias:blank().fill(.5),
   body:null,call:null}
 }
 const scoresFor=widths=>({count:blank(),sum:blank(),base:blank(),loss:widths.map(blank),trusted:widths.map(blank),offset:blank(),frames:0})
 function issue(m,wires,x,first,length,t,scores){
  const blocks=m.brains.map(b=>project(b,wires,x))
  if(scores){
   scores.frames++
   m.last={blocks,t}
  }
  const make=k=>{
   const base=m.bias[k]
   const estimates=m.brains.map((b,j)=>clamp(base+read(b.rows[k],blocks[j])))
   return {k,base,estimates}
  }
  return {blocks,t,items:Array.from({length},(_,j)=>make(first+j)),meal:0,danger:0,hit:0,skin:0}
 }
 function settle(m,q,targets,scores){
  q.items.forEach(({k,base,estimates},i)=>{
   const y=targets[i]
   if(scores){
    scores.count[k]++;scores.sum[k]+=y;scores.base[k]+=(base-y)**2
    const bias=m.offset[k]
    scores.offset[k]+=(clamp(base+bias)-y)**2
    m.offset[k]=bias+.2*(y-base-bias)
    const weighted=estimates.map((v,j)=>base+trust(m,k,j)*(v-base))
    m.lastLesson[k]={base,estimates,weighted,y,t:q.t}
   }
   m.bias[k]+=(y-base)/(++m.count[k]+1)
   m.brains.forEach((b,j)=>{
    // Windows for each output never overlap. The gate still holds the
    // coefficient from issue time. Score before touching any weights.
    const d=estimates[j]-base
    if(scores){
     scores.loss[j][k]+=(estimates[j]-y)**2
     scores.trusted[j][k]+=(base+trust(m,k,j)*d-y)**2
    }
    b.fit[k]+=d*(y-base)
    b.power[k]+=d*d
    const row=b.rows[k],code=q.blocks[j],step=.2*(y-base-read(row,code))
    for(const cell of code)row[cell]=Math.max(-1,Math.min(1,row[cell]+step))
   })
  })
 }
 function observe(pool,c,a,lab){
  if(c.hunter||!c.fly)return
  if(!pool.memory){
   if(lab)lab.fish.delete(c)
   else delete c.fly.association
   return
  }
  let m=lab?lab.fish.get(c):c.fly.association
  if(!pool.reinforce||pool.frozen||!a.fan||a.integration.next.asleep){
   if(m)m.body=m.call=null
   return
  }
  const scores=lab?.scores
  if(!m){
   if(lab){
    m=mind(lab.widths);m.lastLesson=[];m.offset=blank()
    lab.fish.set(c,m)
   }else c.fly.association=m=mind([pool.fly.association])
  }
  const t=pool.t
  if(m.tick!=null&&t!==m.tick+1)m.body=m.call=null
  m.tick=t
  const bumps=c.rim.bumps
  for(const q of [m.body,m.call])if(q){
   q.danger+=+a.integration.sky.hazard
   q.meal+=+!!a.swallowed
   if(bumps>m.previous)q.hit=1
   if(a.hurt)for(let i=0;i<6;i++)q.skin=Math.max(q.skin,a.hurt.levels[i])
  }
  m.previous=bumps
  if(m.body&&t-m.body.t===8){
   const q=m.body
   settle(m,q,[+(q.danger>0),q.hit,q.skin,+(q.meal>0)],scores)
   m.body=null
  }
  if(!pool.signals||pool.language.deaf)m.call=null
  if(m.call&&t-m.call.t===S.windowTicks){
   const q=m.call,reward=Math.min(1,q.meal/2-.8*Math.min(1,q.danger/6))
   settle(m,q,[+(q.meal>0),+(q.danger>0),(reward+1)/2],scores)
   m.call=null
  }
  const call=!m.call&&pool.signals&&!pool.language.deaf&&a.contact
  if(m.body&&!call)return
  const x=cues(c,a),wires=c.fly.model.wires
  if(!m.body&&call){
   const q=issue(m,wires,x,0,7,t,scores)
   m.body={...q,items:q.items.slice(0,4)}
   m.call={...q,items:q.items.slice(4)}
  }else if(!m.body)m.body=issue(m,wires,x,0,4,t,scores)
  else m.call=issue(m,wires,x,4,3,t,scores)
 }
 function create(widths=[512,2048]){
  const fish=new WeakMap(),scores=scoresFor(widths),lab={fish,scores,widths}
  const tap=(p,c,a)=>observe(p,c,a,lab)
  function advance(w){
   const T=browser?Passage:require('../../passage')
   T.advance(w,widths.length?tap:undefined)
  }
  return {scores,widths,advance,observe:tap,inspect:c=>fish.get(c)}
 }
 function enable(w,n=2048){
  if(![0,512,2048].includes(n))throw RangeError('Unknown association width')
  if(!w.basins.every(p=>p.fly&&p.ledges&&p.social))throw Error('Start with a Combined sea')
  for(const p of w.basins){
   if((p.fly.association||0)===n)continue
   p.fly.association=n
   for(const c of p.cells)delete c.fly.association
  }
 }
 // The current command can only use a prediction issued AFTER a previous
 // stroke. Send the trusted change through inherited sensory gains. Motor
 // commands remain the responsibility of the existing controller.
 const trust=(m,k,j=0)=>clamp(m.brains[j].fit[k]/m.brains[j].power[k])
 function signal(p,c){
  const m=c.fly?.association
  if(!p.fly?.association||p.fly.muteAssociation||!m||c.hunter||!p.memory||
    !p.reinforce||p.frozen||m.tick<p.t-1||m.tick>p.t)return null
  const values=blank()
  for(const q of [m.body,p.signals&&!p.language.deaf?m.call:null])if(q){
   for(const {k,base} of q.items){
    const prediction=clamp(base+read(m.brains[0].rows[k],q.blocks[0]))
    values[k]=trust(m,k)*(prediction-base)
   }
  }
  return values
 }
 function connect(p,c,nerves){
  const values=signal(p,c)
  if(values)for(let i=0;i<24;i++)nerves[i]+=c.fly.gains[i]*values[i%labels.length]
 }
 return {create,cues,labels,enable,observe,signal,connect,trust}
})()
if(typeof module!=='undefined')module.exports=AssociationMemory
