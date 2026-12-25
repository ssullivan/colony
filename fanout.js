'use strict'

// Connect a sparse mushroom-body readout to the existing taste controller.
// Inspection builds a temporary decision. Only real ticks commit state.
const Fanout=(()=>{
 const flavor=typeof module==='undefined'?Flavor:require('./flavor')
 const M=typeof module==='undefined'?Mushroom:require('./mushroom')
 const column=typeof module==='undefined'?Column:require('./column')
 const names={full:'Time + sparse learning',sparse:'Sparse learning alone',phase:'Clock pair alone',time:'Time inputs alone',watch:'Sparse prediction only'}
 const labels=['Clock X','Clock Y','Local light','Recent meal','Recent danger','Recent nausea',
  'Green scent','Gold scent','Rose scent','Background scent','Hunger','Breathing','Distress','Pressure',
  'Pressure change','Fullness','Nausea','Relief','Plankton memory','Amber memory','Pearl memory',
  'Recurrent 1','Recurrent 2','Recurrent 3',...Array.from({length:24},(_,i)=>'Temporal '+(2*i+1))]
 const lessons=new WeakMap()
 const stats=()=>({seen:0,credit:0,base:0,adjusted:0,sparse:0,changed:0})
 const clamp=v=>Math.max(-1,Math.min(1,v))
 function hatch(p,c,parent){
  let seed=(p.fly.seed^Math.imul(0x9e3779b1,c.id))>>>0
  const draw=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const model=M.create(seed^0x1f3d5b79,parent?.fly?.model)
  const gains=Array.from({length:24},(_,i)=>{
   const old=parent?.fly?.gains[i]
   return old==null?(draw()-.5)*.4:Math.max(-.3,Math.min(.3,old+.04*(draw()-draw())))
  })
  c.fly={model,gains,events:[null,null,null],stats:stats()}
 }
 function enable(w,mode='full'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown sparse brain mode')
  for(const p of w.basins){
   if(p.fly)continue
   if(!p.foresight||!p.integrated)throw Error('Start with a combined v32 column')
   p.fly={mode,since:p.t,seed:(p.state^0x48c3e61b)>>>0,stats:stats()}
   for(const c of p.cells)hatch(p,c)
  }
  return w
 }
 function clear(c){
  const f=c.fly
  if(!f.stats.seen&&!f.stats.credit&&!f.events.some(v=>v!=null))return
  M.clear(f.model)
  f.events.fill(null)
  lessons.delete(f);f.stats=stats()
 }
 // Use the last committed oscillator state. The next phase and sleep
 // decision have not been computed yet. No minute or season is supplied.
 function timing(p,c){
  const {x,y}=c.temporal.mind
  return [x,y,clamp(2*(c.hydro?.skin?.light??column.light(p,c))-1),...c.fly.events.map(t=>t==null?0:1/(1+(c.age-t)/64))]
 }
 function begin(p,c){
  const time=timing(p,c)
  // The inspector supplies this angle on a disposable settings copy.
  // Only the new inputs rotate. The original clock keeps driving sleep.
  const phi=p.fly.probe
  if(phi){
   const [x,y]=time
   time[0]=Math.cos(phi)*x-Math.sin(phi)*y
   time[1]=Math.sin(phi)*x+Math.cos(phi)*y
  }
  if(p.fly.mode==='phase')time.fill(0,2)
  return {time,project:['full','time','phase'].includes(p.fly.mode),changed:false}
 }
 function project(c,ctx,nerves){
  if(!ctx.project)return
  for(let i=0;i<24;i++)nerves[i]+=c.fly.gains[i]*ctx.time[i%6]
 }
 function inputs(c,ctx){
  const b=c.body,g=c.gut,h=c.temporal.memory
  const x=[...ctx.time,...c.nose.sense,b.hunger,b.breath,b.distress,b.pressure,b.change,g.full,g.nausea,g.relief,
   ...[0,1,2].map(k=>flavor.read(c.palate.flavor,k)),...c.memory.slice(0,3)]
  // Competition controls with shorter state vectors are zero-padded.
  for(let j=0;j<48;j+=2)x.push(clamp(h[j]??0))
  return x
 }
 function adjusted(base,risk){return clamp(base+(1-2*risk))}
 function read(p,c,ctx){
  const x=inputs(c,ctx)
  if(p.fly.mode==='sparse')x.fill(0,0,6)
  return {...M.predict(c.fly.model,x),x}
 }
 function taste(p,c,ctx,k,base){
  if(k<0||k>=3||p.fly.mode==='time'||p.fly.mode==='phase'||!p.memory||!p.reinforce||!p.context)return base
  if(!ctx.read)ctx.read=read(p,c,ctx)
  const v=adjusted(base,ctx.read.risk[k])
  if(Math.abs(v-base)>1e-8)ctx.changed=true
  return p.fly.mode==='watch'||p.fly.silenced?base:v
 }
 function commit(p,c,a){
  if(!p.memory){clear(c);return}
  const f=c.fly
  if(a.integration.sky.hazard)f.events[1]=c.age
  if(!a.fan?.read||a.integration.next.asleep)return
  for(const s of [f.stats,p.fly.stats]){
   s.seen++
   if(a.fan.changed)s.changed++
  }
 }
 function archive(p,c,a,kind,trace){
  const read=a.fan?.read
  if(kind>=3||!read||!trace.prediction)return
  const base=trace.prediction.chosen,risk=read.risk[kind]
  trace.fan={code:read.code,risk,base,adjusted:adjusted(base,risk)}
 }
 function learn(p,c,trace,share,signal){
  if(!trace.fan||p.frozen||!p.memory||!p.reinforce)return
  const {code,risk,base,adjusted}=trace.fan,k=trace.kind,f=c.fly
  // Score the pre-bite estimates before fitting a response. The only
  // label is a delayed signed sensation attributed by the existing gut.
  const bad=+(signal<0)
  for(const s of [f.stats,p.fly.stats]){
   s.credit+=share
   s.base+=share*((1-base)/2-bad)**2
   s.adjusted+=share*((1-adjusted)/2-bad)**2
   s.sparse+=share*(risk-bad)**2
  }
  lessons.set(f,{kind:k,code,risk,share,bad,age:c.age,lag:trace.age})
  M.learn(f.model,code,k,bad,share)
 }
 return {displayLog:lessons,feedback:f=>lessons.get(f),names,labels,enable,hatch,clear,begin,timing,inputs,read,project,taste,commit,archive,learn,adjusted}
})()
if(typeof module!=='undefined')module.exports=Fanout
