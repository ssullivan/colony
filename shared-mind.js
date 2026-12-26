'use strict'

// One private brain per animal. The only teaching signal is the swimmer's
// own delayed sensory observation. No locations, prey labels or fitness.
const SharedMind=(()=>{
 const browser=typeof module==='undefined'
 const loop=browser?LoopBrain:require('./loop-brain')
 const cells=browser?PlaceCells:require('./place-cells')
 const personal=browser?Personal:require('./personal')
 const modes={bus:0,workspace2:2,workspace4:4,workspace:8,workspace16:16,
  reflectOnce:8,reflect:8,reflectSilent:8,reflectShuffle:8,reflectFrozen:8}
 const names=['Vision','Chemical','Body','GRU','SSM','Mushroom','Social','Spatial','World model','Hunter','Family']
 const sizes=[8,4,10,16,32,8,8,8,10,6,8]
 const D=32,H=4,W=D/H,F=64,Y=10,stride=4
 const zeros=n=>Array(n).fill(0)
 const clip=(x,b=1)=>Math.max(-b,Math.min(b,x))
 const sigmoid=x=>1/(1+Math.exp(-x))
 const mse=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0)/Y
 function dot(w,k,x){
  let s=0
  for(let i=0;i<x.length;i++)s+=w[k+i]*x[i]
  return s
 }
 function learn(w,k,x,step){
  for(let i=0;i<x.length;i++)w[k+i]=clip(w[k+i]+step*x[i],3)
 }
 function hatch(p,c,parent){
  const mode=p.life100.mode,n=modes[mode],reflect=mode.startsWith('reflect')
  let seed=p.life100.seed^Math.imul(c.id,0xb5297a4d)
  const draw=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const init=(count,scale)=>Array.from({length:count},()=>scale*(draw()-draw()))
  const m=c.workspace={mode,n,birthSeed:p.life100.seed,updates:0,samples:0,energy:0,queue:[],context:null,last:null,
   projections:sizes.map(size=>init(D*(size+1),1.2/Math.sqrt(size))),
   bus:zeros(D*Y),concat:zeros(Y*sizes.reduce((a,b)=>a+b+1,0)),
   single:sizes.map(k=>zeros((k+1)*Y)),errors:{},histogram:zeros(4)}
  if(!n)return
  m.slots=zeros(n*D)
  m.queries=init(n*D,1.6)
  m.gates=init(3*(2*D+1),.32)
  m.bridge=init(8*D,.4)
  m.local=zeros(D*Y)
  m.head=zeros(8*Y)
  if(!reflect)return
  // As in the small loop, a child inherits the transform, never a
  // parent's experience. The readout and stopping neuron learn in life.
  const prior=parent?.workspace?.block
  m.block=prior?prior.map(x=>draw()<.04?clip(x+.04*(draw()-draw())):x):init(4*D*D+2*D*F,.21)
  m.stop=init(D+2,.36)
 }
 // Slot masks are structural. Missing readings never compete in softmax.
 function senses(c,a,now){
  const v=a.inputs,t=c.temporal?.memory,g=c.temporal?.g,s=a.contact
  const place=cells.tokens(c.places?.cells,c.body.pressure)[0]
  const raw=[
   [v[0],v[1],v[2],v[3],v[4],v[6],v[7],v[8]],
   c.nose?.sense,now,g?.gru?t.slice(0,16):null,g?.ssm?t.slice(g.gru?16:0):null,
   a.fan?[...(a.fan.read?.risk||[0,0,0]),a.fan.mouthPrior,...a.fan.time.slice(0,4)]:null,
   s?[s.level,s.bearing,s.known,s.value,s.attention,v[9],v[10],v[11]]:null,
   place,c.personal?.queue.at(-1)?.value,
   a.sight90?[...a.sight90,...(a.second90||[])].map(x=>x/120):null,
   a.family?.logits]
  return raw.map((x,i)=>x?Array.from({length:sizes[i]},(_,k)=>clip(Number(x[k])||0)).concat(1):null)
 }
 function encode(m,raw){
  const bus=zeros(D),count=raw.filter(Boolean).length
  const tokens=raw.map((x,i)=>{
   if(!x)return null
   const w=m.projections[i],z=zeros(D)
   for(let k=0;k<D;k++)z[k]=dot(w,k*x.length,x)
   const scale=1/Math.sqrt(.001+dot(z,0,z)/D)
   for(let k=0;k<D;k++)bus[k]+=(z[k]=Math.tanh(z[k]*scale))/count
   return {z,scale}
  })
  return {tokens,bus,count}
 }
 // The final input of every projection is the learned source embedding.
 // Backpropagate through tanh and RMS normalization at the launch state.
 function trainSources(m,r,grad,perSource=null,vision=null){
  r.tokens.forEach((t,i)=>{
   if(!t)return
   const x=r.raw[i],u=t.z.map(v=>Math.atanh(clip(v,.99999999)))
   const dz=t.z.map((v,k)=>(perSource?perSource[i][k]:grad[k]/r.count)*(1-v*v))
   const radial=dot(dz,0,u)/D
   for(let k=0;k<D;k++){
    const delta=t.scale*(dz[k]-u[k]*radial)
    if(i===0&&vision)for(let j=0;j<vision.length;j++)
     vision[j]+=m.projections[i][k*x.length+j]*delta
    learn(m.projections[i],k*x.length,x,.035*delta)
   }
  })
 }
 function predict(w,x,now){
  return now.map((v,i)=>v+dot(w,i*x.length,x))
 }
 function train(w,x,pred,y,rate=.28){
  const grad=zeros(x.length),step=rate/(.5+dot(x,0,x))
  for(let i=0;i<Y;i++){
   const k=i*x.length,err=y[i]-pred[i]
   for(let j=0;j<x.length;j++)grad[j]+=err*w[k+j]
   learn(w,k,x,step*err)
  }
  return grad
 }
 function softmax(s){
  const max=Math.max(...s)
  let sum=0
  for(let i=0;i<s.length;i++)sum+=s[i]=Math.exp(s[i]-max)
  for(let i=0;i<s.length;i++)s[i]/=sum
  return s
 }
 function attend(m,r){
  const reads=[],slots=[],mass=zeros(r.tokens.length),length=2*D+1
  for(let j=0;j<m.n;j++){
   const old=m.slots.slice(j*D,j*D+D),candidate=zeros(D),heads=[]
   for(let h=0;h<H;h++){
    const start=h*W
    const attention=softmax(r.tokens.map(t=>{
     if(!t)return -Infinity
     let score=0
     for(let k=start;k<start+W;k++)score+=(old[k]+m.queries[j*D+k])*t.z[k]
     return score/Math.sqrt(W)
    }))
    heads.push(attention)
    for(let i=0;i<attention.length;i++){
     if(!r.tokens[i])continue
     mass[i]+=attention[i]/(m.n*H)
     for(let k=start;k<start+W;k++)candidate[k]+=attention[i]*r.tokens[i].z[k]
    }
   }
   const x=old.concat(candidate,1)
   const write=sigmoid(dot(m.gates,0,x)),keep=sigmoid(dot(m.gates,length,x))
   reads.push(dot(m.gates,2*length,x))
   const z=old.map((v,k)=>(1-write)*keep*v+write*candidate[k])
   slots.push({x,z,write,keep,heads})
   for(let k=0;k<D;k++)m.slots[j*D+k]=z[k]
  }
  softmax(reads)
  const read=zeros(D)
  slots.forEach(({z},j)=>{for(let k=0;k<D;k++)read[k]+=reads[j]*z[k]})
  return {read,reads,slots,mass}
 }
 // One-step credit through the read competition, write, retention and
 // source attention. Truncate at the previous workspace state.
 function trainSlots(m,r,grad,perSource=null){
  const {read,reads,slots}=r.space,length=2*D+1
  slots.forEach(({x,z,write,keep,heads},j)=>{
   let dw=0,dk=0,dr=0
   for(let k=0;k<D;k++){
    dw+=grad[k]*(x[D+k]-keep*x[k])
    dk+=grad[k]*x[k]
    dr+=grad[k]*(z[k]-read[k])
   }
   const delta=[dw*write*(1-write),dk*(1-write)*keep*(1-keep),dr].map(v=>v*reads[j])
   const dc=grad.map((v,k)=>v*reads[j]*write+delta.reduce((s,d,i)=>s+d*m.gates[i*length+D+k],0))
   delta.forEach((v,i)=>learn(m.gates,i*length,x,.09*v))
   heads.forEach((attention,h)=>{
    const start=h*W
    attention.forEach((weight,i)=>{
     if(!weight)return
     const source=r.tokens[i].z
     let reward=0
     for(let k=start;k<start+W;k++)reward+=dc[k]*(source[k]-x[D+k])
     for(let k=start;k<start+W;k++){
      const q=j*D+k
      if(perSource)perSource[i][k]+=weight*(dc[k]+reward*(x[k]+m.queries[q])/Math.sqrt(W))
      m.queries[q]=clip(m.queries[q]+.15*reward*weight*source[k]/Math.sqrt(W),3)
     }
    })
   })
  })
 }
 const scratch={}
 const price=.0002
 function bridge(m,z){
  return Array.from({length:8},(_,i)=>Math.tanh(dot(m.bridge,i*D,z)))
 }
 function reflect(m,r,c){
  const {read}=r.space,rounds=r.rounds=[]
  r.workspace=predict(m.local,read,r.now)
  let z=read
  if(m.block){
   const x=new Float64Array((m.n+1)*D)
   x.set(read);x.set(m.slots,D)
   const limit=m.mode==='reflectOnce'?1:4
   for(let pass=1;pass<=limit;pass++){
    loop.block(x,m.block,D,H,F,scratch)
    z=Array.from(x.subarray(0,D),Math.tanh)
    const features=z.concat(pass/4,1)
    const prob=sigmoid(dot(m.stop,0,features))
    rounds.push({features,prob,value:predict(m.head,bridge(m,z),r.now)})
    if(pass===limit||loop.coin(c,pass+19)>=prob)break
   }
   m.histogram[rounds.length-1]++
  }
  r.z=z
  r.context=bridge(m,z)
  r.value=predict(m.head,r.context,r.now)
  // Controls change only the transmitted token. Forecasts and computation
  // still run, and energy is accounted for on identical terms.
  m.context=m.mode==='reflectSilent'?null:m.mode==='reflectShuffle'?
   [3,6,4,1,7,0,5,2].map(i=>r.context[i]):r.context
 }
 function feedback(m,r,y){
  const grad=train(m.local,r.space.read,r.workspace,y)
  trainSlots(m,r,grad)
  const db=train(m.head,r.context,r.value,y)
  for(let i=0;i<8;i++)learn(m.bridge,i*D,r.z,.05*db[i]*(1-r.context[i]**2))
  // Only a sampled continuation yields a paired comparison. Teach the
  // stopping neuron its realized reduction in error net of pass cost.
  for(let i=0;i<r.rounds.length-1;i++){
   const {features,prob,value}=r.rounds[i]
   const gain=mse(value,y)-mse(r.value,y)-price*(r.rounds.length-1-i)
   learn(m.stop,0,features,clip(8*gain,.2)*(1-prob))
  }
 }
 function settle(m,r,now,plastic){
  const y=now.slice()
  y[4]=r.danger
  function score(name,value){
   const s=m.errors[name]??={sum:0,n:0}
   s.n++;s.sum+=mse(value,y)
  }
  score('Persistence',r.now)
  score('Personal',r.native)
  score('Concatenation',r.flat)
  score('Bus',r.forecast)
  if(r.space){
   score('Workspace',r.workspace)
   score('Output',r.value)
  }
  r.single.forEach((v,i)=>{if(v)score(names[i],v)})
  m.samples++
  m.outcome={predicted:r.value||r.forecast,actual:y}
  if(!plastic)return
  trainSources(m,r,train(m.bus,r.bus,r.forecast,y))
  train(m.concat,r.input,r.flat,y)
  r.single.forEach((v,i)=>{if(v)train(m.single[i],r.raw[i],v,y)})
  if(r.space)feedback(m,r,y)
 }
 function launch(m,c,a,now,native,t){
  const raw=senses(c,a,now)
  const r={...encode(m,raw),raw,now,native,start:t,danger:0}
  r.input=raw.flatMap((x,i)=>x||zeros(sizes[i]+1))
  r.forecast=predict(m.bus,r.bus,now)
  r.flat=predict(m.concat,r.input,now)
  r.single=raw.map((x,i)=>x&&predict(m.single[i],x,now))
  if(m.n){
   r.space=attend(m,r)
   reflect(m,r,c)
  }
  m.updates++
  m.queue.push(r)
  const s=r.space
  m.last={mask:raw.map(Boolean),mass:s?.mass,reads:s?.reads,
   gates:s?.slots.map(v=>[v.write,v.keep]),depth:r.rounds?.length||0,
   probabilities:r.rounds?.map(v=>v.prob),forecast:r.value||r.forecast}
  return m.n?price*(m.n/8+m.last.depth):0
 }
 function commit(p,c,a){
  const m=c.workspace
  if(!p.memory||a.integration.next.asleep){
   if(!p.memory&&m.updates){
    // Erase experience, preserving inherited genes even after migration.
    hatch({life100:{seed:m.birthSeed,mode:m.mode}},c)
    if(m.block)c.workspace.block=m.block
   }
   else {m.context=null;m.queue.length=0;m.slots?.fill(0)}
   return
  }
  const plastic=p.reinforce&&p.forecast&&!p.frozen&&m.mode!=='reflectFrozen'
  if(m.plastic!==plastic||m.tick!=null&&p.t!==m.tick+1){
   m.queue.length=0
  }
  m.plastic=plastic;m.tick=p.t
  for(const r of m.queue)r.danger=Math.max(r.danger,+a.integration.sky.hazard)
  // Stagger the four-stroke clock. Phase is never a network input.
  if((c.age+c.id)%stride)return
  const now=personal.feel(p,c,a)
  while(m.queue.length&&p.t-m.queue[0].start>=personal.delay){
   const r=m.queue.shift()
   if(p.t-r.start===personal.delay)settle(m,r,now,plastic)
  }
  const newest=c.personal?.queue.at(-1)
  const native=newest?.start===p.t?newest.value:c.personal?
   personal.predict(c.personal,personal.scene(p,c,a),4).value:now
  const fee=launch(m,c,a,now,native,p.t)
  c.e-=fee
  m.energy+=fee
 }
 return {modes,names,hatch,senses,commit,launch,settle,price,encode,attend,trainSlots,trainSources,train}
})()
if(typeof module!=='undefined')module.exports=SharedMind
