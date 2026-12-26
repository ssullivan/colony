'use strict'

// A single workspace per fish. Its sources have no policy logits, world
// coordinates, target classes, task labels or recommended directions.
const Unified=(()=>{
 const browser=typeof module==='undefined'
 const S=browser?SharedMind:require('./shared-mind')
 const M=browser?Mushroom:require('./mushroom')
 const P=browser?SparseProjection:require('./experiments/shared-sparse/projection')
 const V=browser?VisualCortex:require('./visual-cortex')
 const channels={Cameras:24,GRU:16,SSM:32,Fusion:24,Cortex:24,Sparse:16,
  Clock:6,Skin:14,Pain:8,Body:14,Signals:15,Feedback:8}
 const names=Object.keys(channels)
 const width=2048,k=104,zero=n=>Array(n).fill(0)
 const clamp=x=>Math.min(1,Math.max(-1,x))
 const projectors=new WeakMap()
 function inherit(m,make,parent){
  const g=m.genes
  g.wires=Array.from({length:4},(_,i)=>M.create(m.seed^Math.imul(i+1,0x53fa1),
   parent?{wires:parent.wires.slice(i*3072,(i+1)*3072)}:null).wires).join('')
  for(const [name,n] of Object.entries(channels))g[name]=make(name,32*(n+1),1.2/Math.sqrt(n))
  g.keys=make('keys',8*32,1.6)
  g.control=make('control',3*65,.32)
  g.effectors=make('effectors',8*17,.6)
  g.review=make('review',32*(32+5+3+1),.37)
  g.halt=make('halt',34,.3)
  g.visual=make('visual',12*1024,.85)
  g.lens=make('lens',2*17,.34)
  const pigments=browser?Spectral:require('./spectral')
  if(parent?.cones||pigments.enabled)g.cones=pigments.inherit(m.seed,parent?.cones)
  else{
   g.texture=make('texture',4*64,1)
   g.blend=make('blend',12*4,.75)
   V.inherit(m,make,parent)
  }
 }
 function reset(m){
  const g=m.genes
  m.stop=g.halt.slice()
  m.unified={visual:g.visual.slice(),lens:g.lens.slice(),focus:[32,32],lensLessons:0,n:8,repeated:0,switched:0,projections:names.map(name=>g[name].slice()),queries:g.keys.slice(),gates:g.control.slice(),
   w:zero(8*width),predict:zero(10*32),pending:null,lessons:0,last:null}
  if(g.texture){
   // Four shared 8×8 filters. Center each one so a uniform patch
   // activates only the original brightness channel.
   const kernels=g.texture.slice()
   for(let i=0;i<256;i+=64){
    const mean=kernels.slice(i,i+64).reduce((a,b)=>a+b,0)/64
    for(let j=i;j<i+64;j++)kernels[j]-=mean
   }
   m.unified.spatial={kernels,blend:g.blend.slice()}
   V.reset(m)
  }
 }
 function sparse(m,x){
  if(!projectors.has(m))projectors.set(m,P.projector(m.genes.wires,k))
  const winners=Array.from(projectors.get(m)(x)),code=zero(8),estimate=zero(8)
  for(const id of winners){
   // Signed feature hashing exposes the active pattern even at birth.
   code[id%8]+=id&8?-.25:.25
   for(let i=0;i<8;i++)estimate[i]+=m.unified.w[8*id+i]/k
  }
  return {winners,estimate,features:code.concat(estimate)}
 }
 function prepare(p,c,a,raw){
  const m=c.plasticMind,u=m.unified,{state,read,fused,next}=a.integration
  const h=c.hydro,b=c.body,skin=h?.skin
  const s=sparse(m,raw.concat(state.slice(0,8),read.slice(16,24)))
  const previous=u.last
  const inputs=[a.images,state.slice(0,16),read.slice(16),fused,
   a.deep?.state.concat(a.deep.features),s.features,
   [next.mind.x,next.mind.y,next.pressure,...(a.fan?.time.slice(3)||[])],
   h?.touch?.signal,a.hurt?.levels,
   [b.change,skin?.warmth,skin?.change,skin?.contrast,...(h?.flow||[0,0,0]),
    c.pitch,c.roll,c.pleasure?.liking,c.gut.relief,+(c.nest?.load!=null),...u.focus.map(d=>Math.log2(d/32)/2)],
   raw.slice(14,26).concat(a.inputs.slice(9)),
   previous?[...previous.motor,previous.error,previous.reward,previous.depth/4]:null]
  const sources=inputs.map((v,i)=>v?Array.from({length:i===0?a.images.length:channels[names[i]]},(_,j)=>clamp(Number(v[j])||0)).concat(1):null)
  const encoded=S.encode(u,sources)
  // attend writes only this decision's scratch copy. Inspection stays pure.
  const scratch={...u,slots:p.memory?m.slots.slice():zero(256)}
  const space=S.attend(scratch,encoded)
  const observation=raw.slice(0,4).concat(raw.slice(26,29),raw[31],raw[29],raw[30])
  return {s,observation,sources,space,slots:scratch.slots,fields:a.fields}
 }
 function commit(m,q,train,continuous){
  const u=m.unified,{s,observation:y,sources,space,slots}=q.scene
  const prev=continuous&&u.pending
  let error=0
  if(prev){
   const {estimate,winners}=prev
   for(let i=0;i<8;i++){
    const delta=y[i]-estimate[i]
    error+=Math.abs(delta)/8
    if(train)for(const j of winners)u.w[j*8+i]=clamp(u.w[j*8+i]+.3*delta)
   }
   if(train){
    const r={raw:prev.sources,...S.encode(u,prev.sources)}
    r.space=prev.space
    const grad=S.train(u.predict,r.space.read,prev.prediction,y)
    const perSource=names.map(()=>zero(32))
    S.trainSlots(u,r,grad,perSource)
    const vision=zero(prev.sources[0].length-1)
    S.trainSources(u,r,grad,perSource,vision)
    const eye=browser?Retina:require('./retina')
    eye.train(u.visual,prev.fields,prev.sources[0],vision,u.spatial,q.scene.fields,u.last.motor)
    u.lessons++
   }
  }
  const prediction=y.map((_,i)=>space.read.reduce((sum,x,j)=>sum+x*u.predict[i*32+j],0))
  u.pending={winners:s.winners,estimate:s.estimate,sources,space,prediction,fields:q.scene.fields}
  m.slots=slots
  u.last={mass:space.mass,reads:space.reads,error,reward:m.future.reward,depth:q.record.rounds.length,
   motor:q.motor,active:s.winners.length,estimates:s.estimate}
 }
 return {names,inherit,reset,prepare,commit}
})()
if(typeof module!=='undefined')module.exports=Unified
