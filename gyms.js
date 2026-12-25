'use strict'

// Small, independent encounters. The tank supplies experience, never
// a correct word. Geometry is the only path from writer to reader.
const Gyms=(()=>{
 const web=typeof module==='undefined'
 const T=web?EventBrain:require('./event-brain')
 const W=web?ShellWriter:require('./shell-writer'),N=web?Nests:require('./nests')
 const C=web?Communication:require('./communication'),S=web?Social:require('./social')
 const L=web?Language:require('./language'),E=web?Expectations:require('./expectations')
 const D=web?Hydro:require('./hydro'),M=web?Pursuit:require('./pursuit')
 const H=web?Hunt:require('./hunter-learning'),R=web?HuntingRange:require('./hunting-range')
 const meal={intake:16,hazard:false},alarm={intake:0,hazard:true}
 const zero={x:0,y:0,z:0},tau=Math.PI*2
 function uniform(seed,i,stream){
  let x=(seed^Math.imul(i+1,0x9e3779b1)^Math.imul(stream+1,0x85ebca6b))>>>0
  x=Math.imul(x^(x>>>16),0x7feb352d)
  x=Math.imul(x^(x>>>15),0x846ca68b)
  return ((x^(x>>>16))>>>0)/4294967296
 }
 function animal(id,x,y,a){
  return {id,x,y,z:62,a,age:220,g:[.55,.6,.52],pitch:0,yawRate:0,v:zero,nest:N.mind(),
   body:{hunger:.6,breath:0,change:0,distress:0},gut:{full:0},
   temporal:{asleep:false,g:{social:[.66,.82,.75]},mind:{social:S.empty()}}}
 }
 function create(kind,seed=1){
  if(kind==='memory')return {kind,seed,round:0,m:T.create(seed)}
  const reader=animal(2,650,177,Math.PI)
  const writer=animal(1,540,160,0)
  writer.temporal.mind.social.w.write=W.empty()
  const p={t:0,state:seed,column:true,cells:[reader],field:[],pursuit:{mode:'blend'},
   physiology:true,signals:true,memory:true,reinforce:true,integrated:true}
  L.enable(p)
  p.social={mode:'individual',completed:0,repeat:0,predictionError:0,anonymousError:0}
  p.language.listen.scent=false
  E.enable(p)
  delete p.field
  return {kind,seed,p,writer,reader,round:0,hunt:H.blank()}
 }
 const pose=c=>[c.x,c.y,c.a]
 const points=s=>s.objects.map(o=>[o.x,o.y])
 function swim(c,cmd,speed=3){
  c.yawRate+=.56*((.055+.38*c.g[2])*cmd.turn-c.yawRate)
  c.a+=c.yawRate
  c.v=D.integrate(c.v,zero,c.a,0,0,speed*cmd.thrust,0,0)
  c.x+=c.v.x;c.y+=c.v.y
 }
 function write(writer,action,frames){
  const c=animal(writer.id,543,160,0)
  const ocean={t:1,cells:[c],forest:{beds:[{x:640,y:160,top:44}]}}
  N.enable({basins:[ocean]},'pulse')
  const s=ocean.nests
  s.objects=[[609,149],[609,171],[575,160]].map(([x,y])=>({x,y,z:62,held:null,settled:true,vz:0,bed:null}))
  const offset=W.offsets[action]
  let released=false
  for(let t=0;t<100;t++){
   const lip=N.lip(ocean,c)
   const carry=c.nest.load!=null
   const target=carry?609+offset:575
   const exit=released||offset==null&&t>=10
   if(frames)frames.push({writer:pose(c),shells:points(s),stage:exit?'Leaving':carry?'Carrying':'Choosing'})
   if(exit&&c.x<515)break
   if(!exit&&offset!=null&&lip.x>=target-.65){
    if(carry){N.release(ocean,c);released=true}
    else if(!N.load(ocean,c,2))throw Error('Missed grip')
   }
   const cmd=exit?M.motor({range:60,down:0,bearing:Math.atan2(Math.sin(Math.PI-c.a),Math.cos(Math.PI-c.a))},c.yawRate,0):
    {turn:0,thrust:Math.max(.1,Math.min(1,(target-lip.x)/8))}
   swim(c,cmd,c.nest.load!=null?2.4:3.4)
   N.follow(ocean,c)
   ocean.t++;N.tick(ocean)
  }
  if(c.x>=515||s.objects.some(o=>!o.settled||o.held!=null))throw Error('Unfinished handoff')
  // A silent writer leaves the third piece at its pickup point, outside
  // the cluster. No owner, action, placement counter or timestamp is read.
  return s
 }
 const awake=()=>({meal:-1,integration:{next:{asleep:false},sky:{hazard:false}},poor:false})
 function signal(p,c,caller){
  const listener={context:[]}
  const e={kind:'sound',band:1,power:1,duration:5,id:100+caller,x:609,y:160,z:62,t:p.t-2}
  p.language.waves=[e]
  L.receive(p,c,Array(12).fill(0),listener)
  p.language.waves=[]
  return listener.contact
 }
 function observe(p,c,caller){
  const a=awake()
  if(caller==null){
   const scan=N.scan(p,c,95)
   if(scan)C.readMark(p,c,a,scan.state,S.traits(c))
  }else a.contact=signal(p,c,caller)
  C.orient(p,c,a,M.motor)
  return a
 }
 function readouts(s){
  if(s.m)return s.m
  const {p,reader:c,writer,kind}=s
  if(kind==='hunt')return {aim:s.hunt.aim[0].slice(),baseline:s.hunt.baseline??0}
  const w=writer.temporal.mind.social.w.write
  const v=[0,1].map(i=>C.meaning(p,c,kind==='shell'?-1:100+i,kind==='shell'?6+i:1,S.traits(c)))
  return {values:v,policy:[W.odds(w,meal),W.odds(w,alarm)]}
 }
 function chase(s,i,frames,mode){
  const u=k=>uniform(s.seed,i,k)
  const c={id:1,arms:{style:0,power:.65},g:[.68,.5,.65],diving:[0,0,0,.5]}
  const course={distance:28+11*u(0),cross:(1+3*u(1))*(u(2)<.5?-1:1),current:.8*u(3)-.4,approach:-1}
  const r=R.run(c,mode==='erase'?H.blank():s.hunt,course,mode==='train'?'learn':'fixed',i*17+1)
  const blank=R.run(c,H.blank(),course,'fixed',i*17+1)
  if(mode==='train')s.hunt=r.weights
  if(frames)for(const [j,q] of r.samples.entries()){
   const prev=r.samples[j-1]||q
   frames.push({hunter:[q.x,q.y,Math.atan2(q.y-prev.y,q.x-prev.x)],
    prey:[q.prey.x,q.prey.y,Math.atan2(course.cross,-1)],stage:H.names[r.kind]})
  }
  return {hit:r.hit,blank:blank.hit,gap:r.gap,turn:r.samples[0].turn,
   kind:H.names[r.kind],event:r.event?.outcome??'lost',error:r.event?.error}
 }
 // Blink, dark water, go light, then a visible food side. No target
 // enters the controller before the recorded choice. A missing cue is
 // silence, and a missing cache keeps every learned parameter intact.
 function memoryTrial(s,mode,animate,sample){
  const training=mode==='train',m=training?s.m:{...s.m,events:s.m.events.slice()}
  const i=sample??s.round
  const right=uniform(s.seed,i,3)>.5,blue=(uniform(s.seed,0,8)>.5)!==right
  let pred,att,labels
  for(let t=0;t<4;t++){
   if(t===2&&mode==='erase')T.clear(m)
   const x=zeros32()
   x[31]=1;x[20+t]=1
   if(!t&&mode!=='remove')x[13+ +(blue!==(mode==='swap'))]=1
   if(t===3)x[right?2:0]=1
   const y=T.observe(m,x,[blue?'Blue':'Gold','Dark','Go',right?'Right':'Left'][t],training)
   if(t===2){
    pred=y[2]-y[0]
    if(animate){att=m.prev.blocks.map(b=>b.att);labels=m.events.map(e=>e.tag)}
   }
  }
  if(training)s.round++
  const frames=animate?[]:null
  if(animate){
   const c=animal(1,609,190,-Math.PI/2)
   for(let j=0;j<32;j++){
    frames.push({reader:pose(c),stage:j<7?blue?'Blue flash':'Gold flash':j<12?'Dark water':j<20?'Predicting':'Food appears',
     flash:j<7?blue?'#7fc8ff':'#ffc35f':null,foodSide:j>=20?right?1:-1:0})
    if(j>=12)swim(c,{turn:j<19?(pred>0?1:-1):0,thrust:.88})
   }
  }
  return {frames,hit:(pred>0)===right,pred,right,att,labels}
 }
 const zeros32=()=>Array(32).fill(0)
 // Training mutates only the two isolated fish. Interventions run on a
 // private clone and stop before either side can learn the answer.
 function run(s,mode='train',animate=true,sample=null){
  if(s.kind==='memory')return memoryTrial(s,mode,animate,sample)
  const train=mode==='train'
  if(!train)s=structuredClone(s)
  const {p,writer,reader:c,seed,kind}=s,i=s.round++,frames=animate?[]:null
  if(kind==='hunt')return {...chase(s,i,frames,mode),frames}
  const draw=sample??i
  const food=uniform(seed,draw,0)<.5
  const shell=kind==='shell',w=writer.temporal.mind.social.w.write
  const flip=mode==='swap',cue=food!==flip?meal:alarm
  const trace=W.choose(w,cue,uniform(seed,draw,1))
  // The read time, side, and posture never depend on the message or sender.
  p.t=shell?Math.round((2*i+2)*tau/.071):i*48+4
  const side=uniform(seed,draw,2)<.5?1:-1
  Object.assign(c,{x:650,y:160+side*20,a:-side*Math.PI/2,yawRate:0,v:zero})
  const mind=c.temporal.mind.social
  delete mind.orient
  if(mode==='erase')delete mind.w.words
  let caller=null
  if(shell){
   p.language.deaf=true
   p.nests=write(writer,trace.action,frames)
   if(mode==='remove')p.nests.objects.pop()
   if(frames)for(let j=0;j<10;j++)frames.push({shells:points(p.nests),stage:'Waiting'})
  }else{
   caller=+(food!==flip)
   if(uniform(seed,0,8)<.5)caller=1-caller
   if(mode==='remove')p.language.deaf=true
  }
  const a=observe(p,c,caller)
  const seek=a.wordGoal?.seek,hit=seek===food
  if(frames){
   const heading=c.a+(a.wordGoal?.bearing??0)
   const range=a.wordGoal?.range??60
   for(let j=0;j<17;j++){
    frames.push({reader:pose(c),shells:shell?points(p.nests):null,caller,
     stage:seek==null?'Undecided':seek?'Approach':'Avoid'})
    const bearing=heading-c.a
    const cmd=j===0?a:M.motor({range:seek?Math.max(1,range-j*2.5):60,down:0,
     bearing:Math.atan2(Math.sin(bearing),Math.cos(bearing))},c.yawRate,0)
    swim(c,seek==null?{turn:0,thrust:.13}:cmd)
   }
  }
  if(train){
   S.finish(p,c,a)
   for(let t=1;t<=S.windowTicks;t++){
    p.t++
    const q=awake()
    if(food&&t===9)q.intake=16
    if(!food&&t<=5)q.integration.sky.hazard=true
    S.finish(p,c,q)
   }
   if(shell)W.feedback(w,trace,(hit?1:seek==null?-.35:-1)-(trace.action===5?0:.04))
  }
  return {food,hit,seek,action:shell?trace.action:null,caller,mark:a.mark?.k,frames,
   value:a.mark?.meaning??a.contact?.meaning??0}
 }
 return {create,run,write,readouts}
})()
if(typeof module!=='undefined')module.exports=Gyms
