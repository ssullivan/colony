'use strict'

// Fit a convex blend of persistence, recent change and the motor forecast.
// A forecast stays fixed while its label travels through the delayed queue.
const Foresight=(()=>{
 const names={near:'Calibrated · 8 ticks',blend:'Calibrated · three horizons',replay:'Calibrated · sleep replay'}
 const limit=12
 const bound=x=>Math.max(0,Math.min(1,x))
 const vector=n=>Array(n).fill(0)
 function meter(){
  return {n:0,raw:vector(5),hold:vector(5),trend:vector(5),used:vector(5),direct:vector(5),slope:vector(5),trusted:0}
 }
 function reset(m){
  m.trust={smooth:null,local:vector(4*15*5),pooled:vector(15*5),dreams:[],replays:0,sleep:0,history:[]}
 }
 function enable(w,mode='blend'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown calibration mode')
  for(const p of w.basins){
   if(p.foresight)continue
   if(!p.imagination)throw Error('Start with a movement predictor')
   p.foresight={since:p.t,mode,scores:[meter(),meter(),meter()],changed:0,choices:0,replays:0}
   for(const c of p.cells)reset(c.imagine)
  }
  return w
 }
 // Minimize the discounted squared residual over the triangle
 // direct >= 0, trend >= 0, direct + trend <= 1. On the boundary,
 // solve the corresponding one-dimensional problem exactly.
 function weights(t,arm,h,i){
  const k=(5*h+i)*5,j=75*arm+k
  const pooled=t.pooled,local=t.local
  const v=n=>local[j+n]+.4*pooled[k+n]
  const ridge=[.008,.02,.04][h]
  const xx=v(0)+ridge,zz=v(1)+ridge,xz=v(2),xy=v(3),zy=v(4)
  const det=xx*zz-xz*xz
  let a=(xy*zz-zy*xz)/det,b=(zy*xx-xy*xz)/det
  if(a<0||b<0||a+b>1){
   const loss=(u,v)=>u*(u*xx-2*xy)+v*(v*zz-2*zy)+2*u*v*xz
   a=bound((xy-zy+zz-xz)/(xx+zz-2*xz));b=1-a
   const direct=bound(xy/xx),slope=bound(zy/zz)
   if(loss(direct,0)<loss(a,b)){a=direct;b=0}
   if(loss(0,slope)<loss(a,b)){a=0;b=slope}
  }
  return [a,b]
 }
 function predict(m,now,raw){
  const t=m.trust
  const trends=[1.25,2,2].map(gain=>now.map((v,i)=>bound(v+gain*(v-(t.smooth?.[i]??v)))))
  const mix=raw.map((series,arm)=>series.map((y,h)=>y.map((_,i)=>weights(t,arm,h,i))))
  const used=raw.map((series,arm)=>series.map((y,h)=>y.map((v,i)=>{
   const [a,b]=mix[arm][h][i]
   return bound(now[i]+a*(v-now[i])+b*(trends[h][i]-now[i]))
  })))
  return {raw,trends,mix,used}
 }
 function archive(q,r){
  if(!q.blend)return
  const {raw,trends,mix}=q.blend
  r.audit={raw:raw[q.arm],trends,mix:mix[q.arm]}
 }
 function fit(v,k,x,z,y,retention){
  v[k]=retention*v[k]+x*x
  v[k+1]=retention*v[k+1]+z*z
  v[k+2]=retention*v[k+2]+x*z
  v[k+3]=retention*v[k+3]+x*y
  v[k+4]=retention*v[k+4]+z*y
 }
 function score(sys,m,r,h,y,frozen){
  // Existing v31 saves may have unfinished pre-upgrade decisions.
  if(!r.audit)return
  const {arm,now,predicted,audit}=r,t=m.trust
  const v=sys.scores[h],raw=audit.raw[h],trend=audit.trends[h],mix=audit.mix[h]
  let weight=0
  for(let i=0;i<5;i++){
   const [a,b]=mix[i]
   v.used[i]+=(predicted[h][i]-y[i])**2
   v.hold[i]+=(now[i]-y[i])**2
   v.raw[i]+=(raw[i]-y[i])**2
   v.trend[i]+=(trend[i]-y[i])**2
   v.direct[i]+=a;v.slope[i]+=b;weight+=a+b
   if(frozen)continue
   const k=(h*5+i)*5,x=raw[i]-now[i],z=trend[i]-now[i],delta=y[i]-now[i]
   fit(t.local,arm*75+k,x,z,delta,.91)
   fit(t.pooled,k,x,z,delta,.95)
  }
  v.n++
  if(weight>=1)v.trusted++
  if(frozen)return
  t.history.unshift({start:r.start,arm,h,now,raw,trend,mix,used:predicted[h],y})
  if(t.history.length>9)t.history.pop()
  if(sys.mode==='replay'){
   t.dreams.push({x:r.x,arm,h,now,y})
   if(t.dreams.length>limit)t.dreams.shift()
  }
 }
 function finish(p,m,a,train){
  const t=m.trust,sys=p.foresight
  if(a.imaging){
   sys.choices++
   if(a.imaging.blend.rawBest!==a.imaging.best)sys.changed++
  }
  if(a.integration.next.asleep){
   t.smooth=null
   if(p.frozen||!t.dreams.length)return
   if(++t.sleep%6===0){
    const r=t.dreams.shift()
    train(m,r,r.h,r.y,.35)
    t.replays++;sys.replays++
   }
  }else{
   const y=a.felt
   if(!t.smooth)t.smooth=y
   else for(let i=0;i<5;i++)t.smooth[i]+=.22*(y[i]-t.smooth[i])
  }
 }
 return {names,limit,enable,reset,weights,predict,archive,score,finish}
})()
if(typeof module!=='undefined')module.exports=Foresight
