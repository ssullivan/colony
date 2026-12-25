'use strict'

// Shared-weight transformer for the Combined brain. No padding or attention
// across animals. One body token and up to four current visual contacts.
const LoopBrain=(()=>{
 const d=8,heads=2,width=d/heads
 const weights=6*d*d+d
 function hatch(c,parent,draw){
  const old=parent?.loop100?.genes
  const genes=Array.from({length:weights},(_,i)=>old?
   Math.max(-1,Math.min(1,old[i]+(draw()<.04 ? .08*(draw()-draw()):0))):
   (i<6*d*d ? .58:.24)*(draw()-draw()))
  c.loop100={genes,w:Array(d).fill(0),looks:0,passes:0,lessons:0,changed:0}
 }
 // Pre-norm with RMSNorm, two scaled dot-product heads, residual output
 // projection and a second residual MLP. The same six matrices at every pass.
 function block(x,g){
  const n=x.length/d,u=new Float64Array(x.length)
  function norm(){
   for(let i=0;i<x.length;i+=d){
    let sum=0
    for(let k=i;k<i+d;k++)sum+=x[k]*x[k]
    const inv=1/Math.sqrt(.00001+sum/d)
    for(let k=i;k<i+d;k++)u[k]=x[k]*inv
   }
  }
  function project(a,m,b,add=false){
   const offset=m*d*d
   for(let i=0;i<x.length;i+=d)for(let j=0;j<d;j++){
    let s=0
    for(let k=0;k<d;k++)s+=a[i+k]*g[offset+j*d+k]
    b[i+j]=(add?b[i+j]:0)+s
   }
  }
  norm()
  const q=new Float64Array(x.length),key=new Float64Array(x.length),v=new Float64Array(x.length)
  project(u,0,q);project(u,1,key);project(u,2,v)
  const scores=new Float64Array(n)
  for(let i=0;i<x.length;i+=d)for(let h=0;h<d;h+=width){
   let max=-Infinity,sum=0
   for(let j=0;j<n;j++){
    let s=0
    for(let k=h;k<h+width;k++)s+=q[i+k]*key[j*d+k]
    scores[j]=s/Math.sqrt(width)
    max=Math.max(max,scores[j])
   }
   for(let j=0;j<n;j++)sum+=scores[j]=Math.exp(scores[j]-max)
   for(let k=h;k<h+width;k++){
    let s=0
    for(let j=0;j<n;j++)s+=scores[j]*v[j*d+k]
    u[i+k]=s/sum
   }
  }
  project(u,3,x,true)
  norm();project(u,4,q)
  for(let i=0;i<q.length;i++)q[i]=Math.tanh(q[i])
  project(q,5,x,true)
 }
 function compare(c,targets,depth,memory){
  const b=c.loop100,body=c.body
  const x=new Float64Array(d*(targets.length+1))
  x.set([-1,body.hunger,body.breath,body.distress,body.pressure,body.change,memory?.[0]||0,memory?.[1]||0])
  for(let i=0;i<targets.length;i++){
   const t=targets[i]
   x.set([1,t.strength,t.side,t.front,t.z/Math.max(1,t.dist),t.taste,t.want||0,
    t.prey100==null?0:(t.prey100-1.5)/1.5],(i+1)*d)
  }
  for(let pass=0;pass<depth;pass++)block(x,b.genes)
  for(let i=0;i<targets.length;i++){
   const t=targets[i],code=[]
   let score=0
   for(let k=0;k<d;k++){
    const feature=Math.tanh(x[(i+1)*d+k])
    code.push(feature)
    score+=feature*(b.genes[6*d*d+k]+(memory?b.w[k]:0))
   }
   t.loopCode=code
   t.loopBias=.35*Math.tanh(score)
   if(t.priority!=null)t.priority+=t.loopBias
  }
 }
 function commit(p,c,a){
  const b=c.loop100
  if(!b)return
  if(!p.memory)b.w.fill(0)
  if(!a.targets?.[0]?.loopCode)return
  b.looks++;b.passes+=p.life100.depth
  if(a.reordered100)b.changed++
  c.e-=.0002*p.life100.depth*(1+a.targets.length)
 }
 function learn(b,x,signal,share){
  if(!x||!b)return
  let prediction=0
  for(let k=0;k<d;k++)prediction+=b.w[k]*x[k]
  const delta=.09*share*(signal-Math.tanh(prediction))
  for(let k=0;k<d;k++)b.w[k]=Math.max(-1,Math.min(1,b.w[k]+delta*x[k]))
  b.lessons++
 }
 return {hatch,compare,commit,learn}
})()
if(typeof module!=='undefined')module.exports=LoopBrain
