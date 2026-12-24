'use strict'

// Three online linear predictors trained on each swimmer's own subsequent
// experience. A second set with no channel or caller runs in shadow.
const Expectations=(()=>{
 const clamp=x=>Math.max(0,Math.min(1,x))
 const blank=()=>[0,0,0]
 function enable(p,policy='selective'){
  if(!p.physiology||!p.social||p.outcomes)return p
  p.outcomes={policy,since:p.t,n:0,loss:blank(),localLoss:blank(),priorLoss:blank(),events:blank(),
   early:0,threats:0,earlyLoss:0,earlyLocal:0}
  // Avoid scoring a partial window from before the upgrade.
  for(const c of p.cells)c.temporal.mind.social.pending=null
  return p
 }
 function read(weights,x){
  if(!weights)return blank()
  return weights.map(w=>{
   let v=0
   for(let i=0;i<x.length;i++)v+=w[i]*x[i]
   return clamp(v)
  })
 }
 function trace(row,now,half){
  const history=row?.outcomes
  if(!history)return blank()
  const weight=history.n/(history.n+2)*2**(-(now-history.at)/half)
  return history.values.map(v=>weight*v)
 }
 function predict(s,row,k,now,genes,context){
  const prior=s.prior?.values||blank()
  const x=[1,...context,...prior]
  // The local control sees exactly the same examples, including timing.
  const features=[...x,...trace(s.channels[k],now,genes.half),...trace(row,now,genes.half)]
  return {prior,features,local:read(s.local,x),forecast:read(s.weights,features)}
 }
 function weigh(info,hunger,body,gain,skill){
  const air=1-clamp(.65*body.breath+body.distress)
  const old=info.attention
  const [food,danger,poor]=info.forecast
  const seek=food*(.22+.78*hunger)
  const avoid=danger+(1-air)*poor
  // Salience and desirability are distinct. A reliable warning can
  // increase sensory gain while encouraging a turn away from the source.
  info.attention=gain*clamp(seek+avoid)
  info.bias=gain*(seek-clamp(avoid))
  info.effort=gain*clamp(seek+danger+.4*poor)
  info.ascent=gain*poor*(1-air)
  if(skill){
   // Retain the older score unless these forecasts have beaten the
   // swimmer's recent base rates. Only completed past trials set trust.
   const weight=clamp(3*Math.max(...skill))
   info.weight=weight
   info.attention=old+weight*(info.attention-old)
   info.bias=old+weight*(info.bias-old)
   info.effort=old+weight*(info.effort-old)
   info.ascent*=clamp(3*skill[2])
  }
 }
 function learn(old,observed,now,rate){
  const prior=old?.values||blank()
  return {values:observed.map((x,i)=>prior[i]+rate*(x-prior[i])),at:now,n:(old?.n||0)+1}
 }
 function train(weights,x,prediction,y,rate){
  weights??=y.map(()=>Array(x.length).fill(0))
  const step=rate/(.1+x.reduce((v,f)=>v+f*f,0))
  for(let i=0;i<3;i++){
   const delta=step*(y[i]-prediction[i])
   for(let j=0;j<x.length;j++)weights[i][j]=.998*weights[i][j]+delta*x[j]
  }
  return weights
 }
 function finish(p,s,r,row,genes,windowTicks){
  const sys=p.outcomes
  const observed=[+(r.food>0),+(r.danger>0),r.poor/windowTicks]
  s.skill??=blank()
  for(let i=0;i<3;i++){
   const advantage=(r.prior[i]-observed[i])**2-(r.forecast[i]-observed[i])**2
   s.skill[i]=.9*s.skill[i]+.1*advantage
   sys.loss[i]+=(r.forecast[i]-observed[i])**2
   sys.localLoss[i]+=(r.local[i]-observed[i])**2
   sys.priorLoss[i]+=(r.prior[i]-observed[i])**2
   sys.events[i]+=observed[i]
  }
  if(!r.hazard){
   sys.early++;sys.threats+=observed[1]
   sys.earlyLoss+=(r.forecast[1]-observed[1])**2
   sys.earlyLocal+=(r.local[1]-observed[1])**2
  }
  sys.n++
  s.weights=train(s.weights,r.features,r.forecast,observed,genes.rate)
  s.local=train(s.local,r.features.slice(0,-6),r.local,observed,genes.rate)
  s.prior=learn(s.prior,observed,p.t,genes.rate)
  const channel=s.channels[r.k]
  channel.outcomes=learn(channel.outcomes,observed,p.t,genes.rate)
  if(row)row.outcomes=learn(row.outcomes,observed,p.t,genes.rate)
 }
 return {enable,predict,weigh,finish}
})()
if(typeof module!=='undefined')module.exports=Expectations
