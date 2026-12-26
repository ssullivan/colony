'use strict'

// A shared, sparse front end and motor head surround six different memories.
// Genomes are plain data. Active state belongs to the swimmer, never the parent.
const Temporal=(()=>{
 const calibration=typeof module==='undefined'?(typeof Calibration==='undefined'?null:Calibration):require('./calibration')
 const dream=typeof module==='undefined'?(typeof Dreaming==='undefined'?null:Dreaming):require('./dreaming')
 const clock=typeof module==='undefined'?MetaClock:require('./metaclock')
 const cortex=typeof module==='undefined'?Cortex:require('./cortex')
 const names=['Recurrent','GRU','Diagonal SSM','Selective SSM','GRU + SSM','Oscillatory SSM']
 const counts=[8,16,32,32,48,32],period=400
 const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v))
 const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
 const zeros=n=>Array(n).fill(0)
 const sig=x=>1/(1+Math.exp(-x))
 const tau=Math.PI*2
 function random(p){
  p.state=(Math.imul(p.state,1664525)+1013904223)>>>0
  return p.state/4294967296
 }
 function genome(type,r){
  const signed=()=>2*r()-1
  // A row holds activation, bias, then source / weight pairs.
  const rows=(n,width,k)=>seq(n,()=>[160,.18*signed(),...seq(k,()=>[Math.floor(r()*width),signed()]).flat()])
  const g={type,attention:seq(12,signed),features:rows(24,12,4),decision:rows(12,24,5),motor:rows(5,12,5),
   sleep:[r(),r(),r(),r(),r()],fusion:rows(24,counts[type],5)}
  // Fixed-width fusion includes a direct sensory path for reflexes.
  for(const row of g.fusion)row.push(counts[type]+Math.floor(r()*24),signed())
  if(type===0)g.recurrent=rows(8,32,6)
  if(type===1||type===4)g.gru=rows(48,40,5)
  if(type>=2){
   // [log2 time constant, source, write, read, bypass, selector, gate, log2 period]
   g.ssm=seq(32,i=>[1+13*(type===5?(i>>1)/15:i/31),Math.floor(r()*24),signed(),signed(),
    .4*signed(),Math.floor(r()*24),3*signed(),3+(i>>1)*.6])
  }
  return g
 }
 function mutate(parent,r){
  const g=structuredClone(parent),delta=()=>r()-r()
  for(const key of ['features','fusion','decision','motor','recurrent','gru']){
   if(!g[key])continue
   for(const row of g[key]){
    if(r()<.023)row[0]=(row[0]&~7)+Math.floor(8*r())
    if(r()<.06)row[0]=(row[0]&7)+8*clamp((row[0]>>3)+Math.round(8*delta()),5,50)
    for(let i=1;i<row.length;i+=2)if(r()<.055)row[i]=clamp(row[i]+.42*delta(),-3,3)
   }
  }
  for(let i=0;i<12;i++)if(r()<.15)g.attention[i]=clamp(g.attention[i]+delta(),-4,4)
  for(let i=0;i<5;i++)if(r()<.24)g.sleep[i]=clamp(g.sleep[i]+.25*delta())
  if(g.ssm)g.ssm.forEach((s,i)=>{
   if(r()<.12)s[0]=clamp(s[0]+1.4*delta(),0,14)
   if(r()<.08)s[7]=clamp(s[7]+.8*delta(),2,14)
   for(const j of [2,3,4,6])if(r()<.09)s[j]=clamp(s[j]+.6*delta(),-5,5)
   for(const j of [1,5])if(r()<.03)s[j]=Math.floor(r()*24)
   if(g.type===5&&i%2){s[0]=g.ssm[i-1][0];s[7]=g.ssm[i-1][7]}
  })
  return g
 }
 function dot(row,x){
  let v=row[1]
  for(let i=2;i<row.length;i+=2)v+=row[i+1]*x[row[i]]
  return v
 }
 function layer(rows,x,output=false,nerves){
  const y=Array(rows.length)
  for(let i=0;i<rows.length;i++)y[i]=cortex.activate(rows[i][0],dot(rows[i],x)+(nerves?nerves[i]:0),output)
  return y
 }
 function brain(g,prev,input,mute=-1,nerves){
  const attended=Array(12)
  for(let i=0;i<12;i++)attended[i]=input[i]*2*sig(input[i]*g.attention[i])
  const x=layer(g.features,attended,false,nerves),state=Array(prev.length),read=Array(prev.length)
  if(g.recurrent){
   const y=layer(g.recurrent,x.concat(prev))
   for(let i=0;i<8;i++)read[i]=state[i]=i===mute?0:y[i]
  }
  if(g.gru){
   const h=x.concat(prev.slice(0,16)),reset=h.slice()
   for(let i=0;i<16;i++)reset[24+i]*=sig(dot(g.gru[i+16],h))
   for(let i=0;i<16;i++){
    const row=g.gru[32+i],z=sig(dot(g.gru[i],h)-1)
    const candidate=cortex.activate(row[0],dot(row,reset))
    read[i]=state[i]=i===mute?0:prev[i]+z*(candidate-prev[i])
   }
  }
  if(g.ssm){
   const offset=g.gru?16:0,osc=g.type===5,select=g.type===3||g.type===4
   for(let i=0;i<32;i++){
    const s=g.ssm[i],k=i+offset,u=x[s[1]]
    // Rate is always positive. Selectivity changes both exposure and readout.
    const gate=select?2*sig(s[6]*x[s[5]]):1
    const a=Math.exp(-gate/2**s[0])
    let last=prev[k]
    if(osc){
     const phase=tau/2**s[7]
     last=last*Math.cos(phase)+(i%2?prev[k-1]:-prev[k+1])*Math.sin(phase)
    }
    state[k]=k===mute?0:a*last+(1-a)*Math.tanh(s[2]*u)
    read[k]=k===mute?0:Math.tanh(s[3]*gate*state[k]+s[4]*u)
   }
  }
  const fused=layer(g.fusion,read.concat(x))
  return {state,read,fused,out:layer(g.motor,layer(g.decision,fused),true)}
 }
 // Relative cost units for sparse connections, nonlinear gates and stored states.
 const costs=[8*6,48*5+48,32*4,32*6,48*5+48+32*6,32*6].map((n,i)=>
  (12+24*4+24*6+12*5+5*5+n+counts[i]*2)*.000022)
 const west=175,east=785,mid=270,radius=91
 function animal(g,id,x,y,a,gen=0){
  return {id,g,x,y,a,gen,age:0,e:100,pressure:0,asleep:false,left:0,phase:0,meals:0,
   memory:zeros(counts[g.type]),signals:[0,0,0],thrust:0}
 }
 function create(seed='lagoon',light=true,mode='legacy',replay=2,law='seasons'){
  const p={seed,state:2166136261,t:0,light,cells:[],serial:0,stats:seq(6,()=>({births:0,ticks:0,cost:0,
   sleeping:0,meals:0,transitions:0,exposed:0})),history:[]}
  for(const ch of seed)p.state=Math.imul(p.state^ch.charCodeAt(0),16777619)
  // Matched positions, orientations and common layers for each sextet.
  for(let j=0;j<6;j++){
   const x=230+random(p)*500,y=60+random(p)*420,a=tau*random(p),state=p.state
   for(let type=0;type<6;type++){
    const stream={state}
    const c=animal(genome(type,()=>random(stream)),++p.serial,x,y,a)
    c.phase=random(stream)*tau
    p.cells.push(c)
   }
   random(p)
  }
  if(mode!=='legacy'){
   p.mode=mode
   for(const c of p.cells)clock.inherit(c,p.state)
  }
  if(mode==='dream'){
   p.calendar=dream.tide(seed,law);p.replay=replay
   for(const c of p.cells)dream.inherit(c,p.state)
  }
  record(p)
  return p
 }
 function record(p){
  const n=zeros(6)
  for(const c of p.cells)n[c.g.type]++
  const entry={t:p.t,n}
  if(p.founderTraits)entry.traits=dream.meanTraits(p.cells)
  p.history.push(entry)
  if(p.history.length>161)p.history.shift()
 }
 const near=(c,x)=>(c.x-x)**2+(c.y-mid)**2<radius**2
 const bloom=t=>t%period>=300&&t%period<365
 const hunger=c=>clamp(1-c.e/160)
 function sense(c,on,sun,peers){
  const dx=east-c.x,dy=mid-c.y,da=west-c.x
  const co=Math.cos(c.a),si=Math.sin(c.a)
  const e=Math.max(1,Math.hypot(dx,dy)),w=Math.max(1,Math.hypot(da,dy))
  return [(dx*co+dy*si)/e,(dy*co-dx*si)/e,(da*co+dy*si)/w,(dy*co-da*si)/w,
   1-e/960,1-w/960,+on,sun,hunger(c),...peers]
 }
 function move(c,inputs,mute=-1,erase=false){
  if(erase)c.memory.fill(0)
  const {state,out}=brain(c.g,c.memory,inputs,mute)
  c.memory=state
  // Common navigation reflex. The signed turn output biases the heading
  // between two fixed landmarks. The optional forecast biases this decision.
  const bias=c.mind?1.35*(c.mind.forecast-.16):0
  const target=480+420*Math.tanh(4*out[0]+bias-(c.mind?.danger?1.2:0))
  const landmarks=inputs[4]!==0||inputs[5]!==0
  const plan=c.mind?.plan&&landmarks?calibration.plan(c,inputs,target,.5+.5*out[1]):null
  const angle=Math.atan2(mid-c.y,(plan?.x??target)-c.x)-c.a
  c.a+=clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.25,.25)
  c.thrust=plan?.effort??(.5+.5*out[1])
  c.x=clamp(c.x+5*c.thrust*Math.cos(c.a),12,948)
  c.y=clamp(c.y+5*c.thrust*Math.sin(c.a),12,528)
  c.signals=out.slice(2).map(v=>Math.max(0,v))
 }
 function sleep(c,input,sun){
  const [threshold,length,wake,rhythm,replay]=c.g.sleep
  if(c.mind)clock.advance(c,sun)
  else c.phase=(c.phase+tau/(260+280*rhythm)+.006*sun*Math.cos(c.phase))%tau
  if(c.asleep&&(!c.left||input[6]*wake>.56||c.e<18))c.asleep=false
  if(!c.asleep&&c.e>=18&&c.pressure>.6+.4*threshold+.16*Math.sin(c.phase)&&!(input[6]&&wake>.56)){
   c.asleep=true;c.left=Math.round(28+length*96)
  }
  if(!c.asleep){c.pressure+=.0035;return false}
  c.left--;c.pressure=Math.max(0,c.pressure-.022)
  c.thrust=0;c.signals=[0,0,0]
  // Rehearse a sensory snapshot of the last meal, without moving or feeding.
  if(!c.mind?.dream&&c.trace&&c.left%8===0&&replay>0){
   const next=brain(c.g,c.memory,c.trace).state
   for(let i=0;i<next.length;i++)c.memory[i]+=replay*(next[i]-c.memory[i])
   c.replays=(c.replays||0)+1
  }
  return true
 }
 function peers(p,c){
  const z=[0,0,0]
  if(p.mutePeers)return z
  for(const o of p.cells){
   if(o===c)continue
   const d=(o.x-c.x)**2+(o.y-c.y)**2
   if(d>=10000)continue
   for(let j=0;j<3;j++)z[j]+=o.signals[j]*(1-d/10000)
  }
  return z.map(v=>v/(1+v))
 }
 function observe(c,on,sun,local,sky){
  const input=sense(c,on,sun,local)
  if(sky){
   input[9]=Math.max(input[9],sky.cue)
   input[10]=Math.max(input[10],+sky.hazard)
  }
  return input
 }
 // One hypothetical awake movement with current memory and forecast held
 // fixed. The copies may turn and replan without touching the live animal.
 function probe(p,c){
  const sky=p.calendar?dream.weather(p.calendar):null
  const sun=p.light?Math.sin(tau*p.t/period):0,on=sky?sky.on:bloom(p.t)
  const local=peers(p,c),input=observe(c,on,sun,local,sky)
  const quiet=observe(c,on,sun,[0,0,0],sky)
  function command(x){
   const body={...c,mind:c.mind?{...c.mind,danger:!!sky?.hazard}:null}
   move(body,x)
   return {turn:body.a-c.a,thrust:body.thrust}
  }
  function appetite(v){
   const x=input.slice();x[8]=v
   return command(x)
  }
  return {local,heard:input.some((v,i)=>v!==quiet[i]),current:command(input),
   quiet:command(quiet),full:appetite(0),hungry:appetite(1)}
 }
 function step(p,on=bloom(p.t)){
  const sky=p.calendar?dream.weather(p.calendar):null
  if(sky)on=sky.on
  const sun=p.light?Math.sin(tau*p.t/period):0
  let left=0,right=0
  const start=sky?p.t===p.calendar.start:p.t%period===0
  if(start)p.atStart=zeros(6)
  // Snapshot signals so traversal order cannot turn one hop into many.
  const local=p.cells.map(c=>peers(p,c))
  for(let i=0;i<p.cells.length;i++){
   const c=p.cells[i],s=p.stats[c.g.type],input=observe(c,on,sun,local[i],sky)
   if(sky)c.mind.danger=sky.hazard
   if(start)p.atStart[c.g.type]++
   c.age++;s.ticks++
   const wasAsleep=c.asleep,resting=sleep(c,input,sun)
   const fee=sky?dream.update(c,sky,sun,p.replay,wasAsleep):c.mind?clock.update(c,on,p.mode==='adaptive',wasAsleep).fee:0
   if(resting)s.sleeping++
   else move(c,input)
   const cost=costs[c.g.type]*(resting ? .24:1)+(c.mind ? .002:0)+(c.mind?.plan ? .002:0)+(c.mind?.cal ? .001:0)+fee
   if(p.mode)s.fees=(s.fees||0)+fee
   s.cost+=cost
   c.e-=cost+(resting ? .012:.046+.033*c.thrust**2+.003*(c.signals[0]+c.signals[1]+c.signals[2]))
   c.site=resting?0:near(c,west)?1:on&&near(c,east)?2:0
   if(sky?.hazard&&near(c,east)){c.e-=.34;c.site=0}
   if(c.site){
    if(!c.mind?.dream)c.trace=input
    if(c.site===1)left++
    else right++
   }
  }
  for(const c of p.cells)if(c.site){
   const gain=c.site===1?Math.min(.14,2.8/left)*(sky?.west??1):Math.min(1.45,16/right)
   c.e=Math.min(185,c.e+gain)
   p.stats[c.g.type].meals++;c.meals++
  }
  if(sky){p.lastPeriod=p.calendar.period;dream.advance(p.calendar)}
  p.t++
  // Overlapping generations in a finite tank. Vacancies and periodic
  // contests are filled by a tournament of residents with stored energy.
  for(let i=p.cells.length-1;i>=0;i--){
   const dead=p.cells[i].e<=0||p.cells[i].age>=14400
   if(!dead)continue
   p.cells.splice(i,1)
  }
  if(p.cells.length&&p.t%60===0){
   const sample=()=>p.cells[Math.floor(random(p)*p.cells.length)]
   let parent=sample()
   for(let j=0;j<5;j++){
    const other=sample()
    if(other.e>parent.e)parent=other
   }
   if(parent.e>=105&&parent.age>=180){
    if(p.cells.length===36){
     let weak=sample()
     for(let j=0;j<4;j++){
      const other=sample()
      if(other.e<weak.e)weak=other
     }
     if(weak!==parent&&weak.e<parent.e)p.cells.splice(p.cells.indexOf(weak),1)
    }
    if(p.cells.length<36){
     parent.e-=47
     const child=animal(mutate(parent.g,()=>random(p)),++p.serial,parent.x,parent.y,parent.a+Math.PI,parent.gen+1)
     child.e=42;child.phase=random(p)*tau
     if(p.mode)clock.inherit(child,p.state,parent)
     if(sky)dream.inherit(child,p.state,parent)
     p.cells.push(child);p.stats[child.g.type].births++
    }
   }
  }
  if((sky?p.t===p.calendar.start:p.t%period===0)&&p.atStart){
   for(let i=0;i<6;i++)p.stats[i].exposed+=p.atStart[i]
   for(const c of p.cells)if(c.age>=(sky?p.lastPeriod:period))p.stats[c.g.type].transitions++
  }
  if(p.t%100===0)record(p)
 }
 return {names,counts,costs,create,genome,mutate,brain,step,hunger,sense,probe,move,near,bloom,west,east,mid,radius,period,animal,sleep}
})()
if(typeof module!=='undefined')module.exports=Temporal
