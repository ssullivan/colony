'use strict'

// Streaming causal Transformer. Each fish has independent weights and a
// bounded activation cache. Gradients stop at earlier cached keys and values.
const EventBrain=(()=>{
 const D=32,heads=4,B=8,limit=32,step=4
 const zeros=n=>Array(n).fill(0),unit=x=>Math.max(-1,Math.min(1,x))
 const plus=(a,b)=>a.map((v,i)=>v+b[i])
 function create(seed){
  let bits=seed|0
  const rand=()=>((bits=Math.imul(bits,1664525)+1013904223>>>0)/4294967296)
  const matrix=(n,m,scale=1)=>Array.from({length:n*m},()=>scale*(rand()*2-1)*Math.sqrt(3/n))
  const block=()=>({q:matrix(D,D,.7),k:matrix(D,D,.7),v:matrix(D,D,.7),o:matrix(D,D,.65),
   up:matrix(D,64,.7),down:matrix(64,D,.5)})
  return {seed,w:{embed:matrix(32,D),layers:[block(),block()],out:matrix(D+4,B,.15)},
   events:[],prev:null,updates:0,n:0,loss:0,naive:0,skill:0}
 }
 function mul(w,x){
  const n=x.length,y=zeros(w.length/n)
  for(let i=0,k=0;i<y.length;i++)for(let j=0;j<n;j++)y[i]+=w[k++]*x[j]
  return y
 }
 // dL/dx is calculated from the pre-update matrix. Clipped SGD keeps
 // individual rare transitions from dominating a whole lifetime.
 function back(w,x,dy,rate){
  const dx=zeros(x.length)
  for(let i=0,k=0;i<dy.length;i++){
   const g=dy[i],s=rate*unit(g)
   for(let j=0;j<x.length;j++,k++){
    dx[j]+=w[k]*g
    w[k]=Math.min(3,Math.max(-3,w[k]-s*x[j]))
   }
  }
  return dx
 }
 const scale=x=>1/Math.sqrt(.01+x.reduce((s,v)=>s+v*v,0)/D)
 function norm(x){
  const r=scale(x)
  return x.map(v=>r*v)
 }
 function grad(x,y,g){
  const s=scale(x),mean=y.reduce((a,v,i)=>a+v*g[i],0)/D
  return y.map((v,i)=>s*(g[i]-v*mean))
 }
 function attend(w,x,cache,l){
  const u=norm(x),q=mul(w.q,u),kv={k:mul(w.k,u),v:mul(w.v,u)}
  const rows=cache.map(e=>e.layers[l]).concat(kv)
  const mix=zeros(D),att=[]
  for(let h=0;h<heads;h++){
   const off=h*B
   const scores=rows.map((r,t)=>{
    let v=0
    for(let i=off;i<off+B;i++)v+=q[i]*r.k[i]
    return v/Math.sqrt(B)-Math.abs(rows.length-1-t-[0,1,2,4][h])*[.02,.4,.8,.6][h]
   })
   const top=Math.max(...scores),exp=scores.map(z=>Math.exp(z-top)),sum=exp.reduce((a,b)=>a+b)
   const a=exp.map(v=>v/sum)
   att.push(a)
   for(let t=0;t<rows.length;t++)
    for(let j=off;j<off+B;j++)mix[j]+=a[t]*rows[t].v[j]
  }
  const z=plus(x,mul(w.o,mix)),v=norm(z),h=mul(w.up,v).map(t=>Math.max(0,t))
  return {x,u,q,kv,att,mix,z,v,h,y:plus(z,mul(w.down,h))}
 }
 function backward(w,b,rows,dy,lr){
  const dh=back(w.down,b.h,dy,lr)
  const dv=back(w.up,b.v,dh.map((v,i)=>b.h[i]>0?v:0),lr)
  const dz=plus(dy,grad(b.z,b.v,dv))
  const dm=back(w.o,b.mix,dz,lr),dq=zeros(D),dk=zeros(D),dv0=zeros(D)
  for(let h=0;h<heads;h++){
   const off=h*B
   for(let t=0;t<rows.length;t++){
    const r=rows[t],a=b.att[h][t]
    let score=0
    for(let i=off;i<off+B;i++)score+=dm[i]*(r.v[i]-b.mix[i])
    const ds=a*score/Math.sqrt(B)
    for(let i=off;i<off+B;i++){
     dq[i]+=ds*r.k[i]
     if(t===rows.length-1){dk[i]=ds*b.q[i];dv0[i]=a*dm[i]}
    }
   }
  }
  const du=plus(back(w.q,b.u,dq,lr),plus(back(w.k,b.u,dk,lr),back(w.v,b.u,dv0,lr)))
  return plus(dz,grad(b.x,b.u,du))
 }
 function learn(m,target){
  const t=m.prev,w=m.w
  const lr=.03
  const d=t.pred.map((v,i)=>(v-target[i])/B)
  const g=back(w.out,t.fused,d,lr*3)
  let dy=grad(t.y,t.fused.slice(0,D),g.slice(0,D))
  for(let i=1;i>=0;i--)dy=backward(w.layers[i],t.blocks[i],m.events.map(e=>e.layers[i]),dy,lr)
  back(w.embed,t.x,dy,lr)
  m.updates++
 }
 function clear(m){m.events=[];m.prev=null}
 function observe(m,x,tag,train=true){
  if(m.prev){
   let loss=0,naive=0
   for(let i=0;i<B;i++){
    loss+=(m.prev.pred[i]-x[i])**2/B
    naive+=(m.prev.x[i]-x[i])**2/B
   }
   m.loss+=loss;m.naive+=naive;m.n++
   if(train){m.skill+=.07*(naive-loss-m.skill);learn(m,x)}
  }
  if(m.events.length>=limit)m.events.shift()
  const blocks=[]
  let y=mul(m.w.embed,x)
  for(let l=0;l<2;l++){
   const b=attend(m.w.layers[l],y,m.events,l)
   blocks.push(b);y=b.y
  }
  const fused=norm(y).concat(x.slice(24,28))
  const pred=mul(m.w.out,fused).map(v=>1/(1+Math.exp(-v)))
  m.events.push({tag,layers:blocks.map(b=>b.kv)})
  m.prev={x,blocks,y,fused,pred}
  return pred
 }
 function enable(w,mode){
  if(!['shadow','guide'].includes(mode))throw Error('Unknown event policy')
  for(const p of w.basins){
   p.events92={mode,since:p.t,changes:0}
   for(const c of p.cells)hatch(p,c)
  }
 }
 function hatch(p,c){c.events92=create(p.state^Math.imul(c.id,0x67452301))}
 function sample(c,a){
  const i=a.inputs,b=c.body,q=a.integration,r=a.contact,s=q.state||[]
  const x=[...i.slice(0,3),+q.sky.hazard,b.breath,b.hunger,+(!!r),a.hurt?.severity??0,
   ...i.slice(3,5),...i.slice(6,12),b.pressure,b.change,a.turn,a.thrust,a.dive,
   q.sun,+(!!a.mark),r?.meaning||0,s[0]||0,s[1]||0,s[16]||0,s[17]||0,
   ...(a.hidden||[]).slice(0,3),1]
  return x.map(v=>unit(v))
 }
 // Consume an earlier prediction before the ordinary safety layers.
 function guide(p,c,a){
  const m=c.events92
  if(p.events92.mode!=='guide'||!p.memory||!m.prev||m.n<12||m.skill<=0||
    c.hunter||a.wordGoal||a.rest||a.evade||a.alarm||a.surfacing||a.grip||
    a.integration.next.asleep||a.integration.sky.hazard||c.body.distress>.12)return
  const [l,front,r,danger,,,call]=m.prev.pred
  const strength=Math.min(.24,m.skill*5)
  const turn=unit(a.turn+strength*(r-l)*(1-danger))
  const drive=Math.max(0,unit(a.thrust+strength*(front-.5*danger)))
  if(p.signals)for(let j=0;j<a.emit.length;j++)a.emit[j]=unit(a.emit[j]*(1+strength*(call-.5)))
  a.forecast92=turn!==a.turn||drive!==a.thrust
  a.turn=turn;a.thrust=drive
 }
 function commit(p,c,a){
  const m=c.events92
  if(!p.memory){if(m.prev||m.n)hatch(p,c);return}
  if(a.forecast92)p.events92.changes++
  if(a.integration.next.asleep){if(m.prev)clear(m);return}
  if((p.t+c.id)%step)return
  const x=sample(c,a)
  observe(m,x,x[3]?'Threat':a.mark?'Mark':x[6]?'Call':x[0]+x[1]+x[2]>.2?'Food':'Swim',p.reinforce&&!p.frozen)
 }
 return {create,observe,clear,enable,hatch,commit,guide,limit,step}
})()
if(typeof module!=='undefined')module.exports=EventBrain
