'use strict'

// Shared-weight transformer for the Combined brain. No padding or attention
// across animals. One body, up to four visual contacts, and in trained
// modes up to three place memories plus the previous intended heading.
const LoopBrain=(()=>{
 const d=8
 const brain=typeof module==='undefined'?Cognition:require('./cognition')
 const cells=typeof module==='undefined'?PlaceCells:require('./place-cells')
 const weights=6*d*d+d,limit=4,unit=.0002
 const zeros=()=>Array(9).fill(0)
 const bound=x=>Math.max(-2,Math.min(2,x))
 function startingWeights(mode){
  const init=typeof module==='undefined'?BirthWeights:require('./birth-weights')
  const matrix=mode==='trained'?init.block:init.permutation.map(i=>init.block[i])
  return matrix.concat(init.head)
 }
 function hatch(c,parent,draw,mode){
  const school=mode==='trained'||mode==='shuffled'

  const old=parent?.loop100?.genes
  const genes=school?startingWeights(mode):Array.from({length:weights},(_,i)=>old?
   Math.max(-1,Math.min(1,old[i]+(draw()<.04 ? .08*(draw()-draw()):0))):
   (i<6*d*d ? .58:.24)*(draw()-draw()))
  c.loop100={genes,w:Array(d).fill(0),looks:0,passes:0,lessons:0,changed:0}
  if(school){
   c.loop100.school=mode
   c.loop100.plan=[0,0,0,0]
  }
  if(school||mode==='adaptive'||mode==='fixedGate'||mode==='blindGate'){
   const prior=parent?.loop100?.gate?.prior
   // An inherited bias toward a second look at close calls. The control
   // inherits the same biases, but never adjusts the stopping neuron.
   const start=[-1.8,1.1,.65,.5,-.25,-.8,-.75,.95,-.8]
   c.loop100.gate={fixed:mode==='fixedGate',blind:mode==='blindGate',prior:school?start:start.map((x,i)=>
    Math.max(-4,Math.min(4,(prior?.[i]??x)+(prior?.length ? .06:.18)*(draw()-draw())))),
    w:zeros(),trace:zeros(),baseline:[0,0,0],updates:0,meals:0,
    histogram:[0,0,0,0],views:[0,0,0],passes:[0,0,0],energy:0,last:0,
    learnedChanges:0,forecastChanges:0,forecasts:0,compared:[0,0,0],flips:[0,0,0],revised:0,recalls:0,plans:0}
  }
 }
 // Pre-norm with RMSNorm, two scaled dot-product heads, residual output
 // projection and a second residual MLP. The same six matrices at every pass.
 function block(x,g,d=8,heads=2,ff=d,scratch={},tape=null){
  const n=x.length/d,width=d/heads
  const buffer=(name,size)=>scratch[name]?.length===size?scratch[name]:(scratch[name]=new Float64Array(size))
  const u=buffer('u',x.length)
  function norm(){
   for(let i=0;i<x.length;i+=d){
    let sum=0
    for(let k=i;k<i+d;k++)sum+=x[k]*x[k]
    const inv=1/Math.sqrt(.00001+sum/d)
    for(let k=i;k<i+d;k++)u[k]=x[k]*inv
   }
  }
  function project(a,offset,b,add=false,inputs=d,outputs=d){
   if(n===9&&inputs>=32){
    for(let j=0;j<outputs;j++)for(let t=0;t<9;t+=3){
     let s0=0,s1=0,s2=0
     const g0=offset+j*inputs,x0=t*inputs
     for(let k=0;k<inputs;k++){
      const w=g[g0+k]
      s0+=a[x0+0*inputs+k]*w
      s1+=a[x0+1*inputs+k]*w
      s2+=a[x0+2*inputs+k]*w
     }
     b[(t+0)*outputs+j]=(add?b[(t+0)*outputs+j]:0)+s0
     b[(t+1)*outputs+j]=(add?b[(t+1)*outputs+j]:0)+s1
     b[(t+2)*outputs+j]=(add?b[(t+2)*outputs+j]:0)+s2
    }
    return
   }
   for(let i=0;i<n;i++)for(let j=0;j<outputs;j++){
    let s=0
    for(let k=0;k<inputs;k++)s+=a[i*inputs+k]*g[offset+j*inputs+k]
    b[i*outputs+j]=(add?b[i*outputs+j]:0)+s
   }
  }
  norm()
  if(tape){
   tape.first=u.slice()
   tape.weights=new Float64Array(n*heads*n)
  }
  const q=buffer('q',x.length),key=buffer('key',x.length),v=buffer('v',x.length)
  project(u,0,q);project(u,d*d,key);project(u,2*d*d,v)
  const scores=buffer('scores',n)
  for(let i=0;i<x.length;i+=d)for(let h=0;h<d;h+=width){
   let max=-Infinity,sum=0
   for(let j=0;j<n;j++){
    let s=0
    for(let k=h;k<h+width;k++)s+=q[i+k]*key[j*d+k]
    scores[j]=s/Math.sqrt(width)
    max=Math.max(max,scores[j])
   }
   for(let j=0;j<n;j++)sum+=scores[j]=Math.exp(scores[j]-max)
   if(tape)for(let j=0;j<n;j++)tape.weights[(i+h)/width*n+j]=scores[j]/sum
   for(let k=h;k<h+width;k++){
    let s=0
    for(let j=0;j<n;j++)s+=scores[j]*v[j*d+k]
    u[i+k]=s/sum
   }
  }
  if(tape)tape.attended=u.slice()
  project(u,3*d*d,x,true)
  const hidden=ff===d?q:buffer('hidden',n*ff)
  norm();project(u,4*d*d,hidden,false,d,ff)
  for(let i=0;i<hidden.length;i++)hidden[i]=Math.tanh(hidden[i])
  if(tape)Object.assign(tape,{q,key,v,hidden,second:u,middle:x.slice()})
  project(hidden,4*d*d+d*ff,x,true,ff,d)
 }
 // Deterministic exploration. Inspecting a fish consumes no simulation
 // randomness, and replaying a stroke samples the same stopping policy.
 function coin(c,pass){
  let n=Math.imul(c.id,0x9e3779b1)^Math.imul(c.age,0x85ebca6b)^Math.imul(pass,0x51d7348d)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  return ((n^(n>>>15))>>>0)/4294967296
 }
 function probability(g,features,memory,n=features.length){
  let score=0
  for(let i=0;i<n;i++)score+=features[i]*(g.prior[i]+(memory?g.w[i]:0))
  return 1/(1+Math.exp(-score))
 }
 // Only forecasts launched on an earlier stroke are available here.
 // Their expected sensations and historical errors are private to this fish.
 function outlook(m){
  const prediction=m?.queue.at(-1)
  if(!prediction)return null
  const y=prediction.value
  const strain=Math.max(y[1],y[2],y[3],y[4],y[5])
  let mse=0
  for(let i=0;i<7;i++)mse+=m.loss[i]
  return [Math.min(1,6*Math.sqrt(mse/7)),strain]
 }
 function compare(c,targets,depth,memory,thought,hunger=c.body.hunger){
  if(!targets.length||!depth)return
  const b=c.loop100,body=c.body,g=b.gate
  const context=b.school&&memory?cells.tokens(c.places?.cells,body.pressure):[]
  if(memory&&c.workspace?.context)context.push(c.workspace.context)
  if(b.school&&memory&&b.plan[3]>.12){
   const [side,front,down,strength]=b.plan
   context.push([0,.5,side,front,down,.55,strength,0])
  }
  const x=new Float64Array(d*(targets.length+1+context.length))
  x.set([-1,body.hunger,body.breath,body.distress,body.pressure,body.change,memory?.[0]||0,memory?.[1]||0])
  for(let i=0;i<targets.length;i++){
   const t=targets[i]
   x.set([1,t.strength,t.side,t.front,t.z/Math.max(1,t.dist),t.taste,t.want||0,
    t.prey100==null?0:(t.prey100-1.5)/1.5],(i+1)*d)
   t.loopCode=Array(d)
  }
  for(let j=0;j<context.length;j++)x.set(context[j],d*(1+targets.length+j))
  const cap=g?Math.min(limit,depth):depth
  const base=g&&targets.map(t=>t.priority??brain.priority(t,hunger,memory)/4)
  let previous=-1
  if(g){
   thought??={}
   thought.grad=zeros()
   thought.outlook=memory&&!g.blind&&thought.forecast?outlook(c.personal):null
   thought.learnedChange=thought.forecastChange=false
   thought.tokens=x.length/d
   thought.leaders=[]
   thought.recalled=context.some(t=>t[7]!==0)
   thought.plan=context.some(t=>t[7]===0)
   for(let i=0;i<base.length;i++)if(previous<0||base[i]>base[previous])previous=i
  }
  for(let pass=1;pass<=cap;pass++){
   block(x,b.genes)
   if(!g&&pass<cap)continue
   let top=-Infinity,runner=-Infinity,leader=0,drift=0
   for(let i=0;i<targets.length;i++){
    const t=targets[i]
    let score=0
    for(let k=0;k<d;k++){
     const feature=Math.tanh(x[(i+1)*d+k])
     t.loopCode[k]=feature
     score+=feature*(b.genes[6*d*d+k]+(memory?b.w[k]:0))
    }
    const bias=.35*Math.tanh(score)
    if(g){
     const value=base[i]+bias
     drift=Math.max(drift,Math.abs(bias-(t.loopBias||0)))
     if(value>top){runner=top;top=value;leader=i}
     else if(value>runner)runner=value
    }
    t.loopBias=bias
   }
   if(!g)break
   thought.passes=pass
   thought.leaders.push(leader)
   thought.aim=targets[leader]
   // Express both margins in units of transformer bias. One target has
   // infinite margin. The bucket is for reporting and the reward baseline.
   const tie=Math.exp(-4*(top-runner))
   if(pass===1)thought.bucket=targets.length===1?0:tie<.5?1:2
   if(pass===cap)break
   const features=[1-tie,tie,+(previous!==leader),drift/.7,hunger,body.breath,pass-1,thought.outlook?.[0]||0,thought.outlook?.[1]||0]
   const prob=probability(g,features,memory)
   const sample=coin(c,pass),again=sample<prob
   // Same draw, same view. These counterfactuals only feed the inspector.
   if(again!==(sample<probability(g,features,false)))thought.learnedChange=true
   if(thought.outlook&&again!==(sample<probability(g,features,memory,7)))thought.forecastChange=true
   // Gradient of the log probability of the actual sequence of decisions.
   for(let k=0;k<features.length;k++)thought.grad[k]+=(+again-prob)*features[k]
   if(!again)break
   previous=leader
  }
  for(const t of targets)if(t.priority!=null)t.priority+=t.loopBias
 }
 function commit(p,c,a){
  const b=c.loop100
  if(!b)return
  const g=b.gate,t=a.thought
  if(!p.memory){
   b.w.fill(0)
   if(g){g.w.fill(0);g.baseline.fill(0)}
  }
  if(g){
   const train=!g.fixed&&p.memory&&p.reinforce&&!p.frozen&&!a.integration.next.asleep&&!a.evade&&!a.surfacing
   if(!train||!t)g.trace.fill(0)
   if(!t)return
   t.train=train
   if(train)for(let i=0;i<g.trace.length;i++)g.trace[i]=.75*g.trace[i]+t.grad[i]
   g.histogram[t.passes-1]++;g.last=t.passes
   if(t.recalled)g.recalls++
   if(t.plan)g.plans++
   if((c.deliberation||a.targets.length>1)&&t.passes>1){
    const final=t.leaders.at(-1)
    if(t.leaders[0]!==final)g.revised++
    // A pass matters to the final ranking if stopping just before it
    // would have selected another target. Denominator is reached views.
    for(let i=1;i<t.passes;i++){
     g.compared[i-1]++
     if(t.leaders[i-1]!==final)g.flips[i-1]++
    }
   }
   if(t.learnedChange)g.learnedChanges++
   if(t.forecastChange)g.forecastChanges++
   if(t.outlook)g.forecasts++
   g.views[t.bucket]++;g.passes[t.bucket]+=t.passes
   g.energy+=unit*t.tokens*t.passes
  }else if(!a.targets?.[0]?.loopCode)return
  const passes=t?.passes??p.life100.depth
  b.looks++;b.passes+=passes
  if(a.reordered100)b.changed++
  c.e-=unit*passes*(t?.tokens??1+a.targets.length)
 }
 function adjust(g,gradient,amount){
  for(let k=0;k<g.w.length;k++)g.w[k]=bound(g.w[k]+amount*gradient[k])
 }
 // Bounded recurrent activity, rotated by sensed yaw. A plan fades
 // out of sight, and resets on contact, danger or interrupted sensing.
 function carry(p,c,a){
  const v=c.loop100.plan,t=a.thought?.aim
  if(!p.memory||a.swallowed||a.victim||a.evade||a.surfacing||a.integration.next.asleep||a.feltSting){
   v.fill(0);return
  }
  const side=t?.side??v[0],front=t?.front??v[1]
  const turn=a.strideCue?.turn??a.motionCue?.yaw??0
  const u=Math.cos(turn),s=Math.sin(turn)
  v[0]=side*u-front*s;v[1]=front*u+side*s
  if(t)v[2]=t.z/Math.max(t.dist,1)
  v[3]=t?1:.88*v[3]
 }
 function progress(c,a){
  const t=a.thought
  if(!t?.train||!Number.isFinite(a.progress))return
  const g=c.loop100.gate,i=t.bucket
  // Reuse the planner's estimate of progress. Normalize the incremental
  // neural bill by a nominal .03 energy stroke. Only commit pays it.
  const reward=Math.max(-1,Math.min(1,a.progress))-unit*t.tokens*(t.passes-1)/.03
  const advantage=reward-g.baseline[i]
  g.baseline[i]+=.08*advantage
  adjust(g,t.grad,.06*advantage)
  g.updates++
 }
 function feedback(g,trace,signal,share){
  if(!g||g.fixed)return
  adjust(g,trace,.16*share*signal)
  g.meals++
 }
 function learn(b,x,signal,share){
  if(!x||!b)return
  let prediction=0
  for(let k=0;k<d;k++)prediction+=b.w[k]*x[k]
  const delta=.09*share*(signal-Math.tanh(prediction))
  for(let k=0;k<d;k++)b.w[k]=Math.max(-1,Math.min(1,b.w[k]+delta*x[k]))
  b.lessons++
 }
 return {hatch,compare,commit,learn,limit,progress,carry,feedback,probability,block,coin}
})()
if(typeof module!=='undefined')module.exports=LoopBrain
