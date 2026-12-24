'use strict'

// Each fish owns its own predictors. No source identity, coordinates,
// material labels, damage causes or other swimmers' memories are inputs.
const Associations=(()=>{
 const modes={mix:'Adaptive mixture',calibrated:'Calibrated mixture',equal:'Equal mixture',odor:'Scent alone',episode:'Episode alone'}
 const zeros=()=>[0,0,0,0,0,0]
 function hatch(){
  return {links:[],events:[],errors:[[0,0,0],[0,0,0]],samples:[0,0],pulses:0,fit:[[0,0],[0,0]]}
 }
 function features(c,view,blind){
  const tree=view?.[0]
  return {smell:blind?null:c.nose.sense.slice(),pressure:Math.round(16*c.body.pressure)/16,
   shape:tree?.kind??-1,range:tree?Math.round(Math.hypot(tree.side,tree.front)/16):0}
 }
 function match(a,b){
  if(!a||!b)return 0
  const d=(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2+(a[3]-b[3])**2
  return d>.24?0:Math.exp(-d/.042)
 }
 // Generalized odor weights and individual episodes are independent.
 // A memory of a specific scene additionally needs a matching pressure
 // and similar glimpse of the nearest visible canopy.
 function recall(list,x,scene){
  const out=zeros()
  let total=0
  for(let i=0;i<list.length;i++){
   const e=list[i]
   if(scene&&e.shape!==x.shape)continue
   let w=match(e.smell,x.smell)
   if(!w)continue
   if(scene)w*=Math.exp(-i/4-42*(x.pressure-e.pressure)**2-.32*(x.range-e.range)**2)
   for(let k=0;k<6;k++)out[k]+=w*e.y[k]
   total+=w
  }
  if(total>1)for(let k=0;k<6;k++)out[k]/=total
  return out
 }
 function predict(m,x,near,mode){
  const votes=[near?.risk||zeros(),recall(m.links,x,false),recall(m.events,x,true)]
  const bin=+(!!near&&near.cue.some(Boolean))
  const gate=mode==='odor'?[0,1,0]:mode==='episode'?[0,0,1]:mode==='equal'?[1,1,1]:
   m.errors[bin].map(e=>Math.exp(-7*e))
  const sum=gate[0]+gate[1]+gate[2]
  for(let i=0;i<3;i++)gate[i]/=sum
  const risk=votes[0].map((v,k)=>v*gate[0]+votes[1][k]*gate[1]+votes[2][k]*gate[2])
  // Shrink toward a quiet forecast when recent warnings overshot.
  // Fit one scale in each context with a small ridge penalty.
  const [cross,square]=m.fit[bin]
  const scale=Math.min(1,cross/(.25+square))
  const output=mode==='calibrated'?risk.map(v=>v*scale):risk
  return {cue:near?.cue,x,bin,gate,votes,raw:risk,scale,risk:output,peak:Math.max(...output)}
 }
 // Score each forecast issued before the move against the same new
 // six-site contact. This gate never sees the outcome before routing.
 function learn(m,r,touch){
  const {x,bin,votes}=r
  const errors=m.errors[bin]
  for(let i=0;i<3;i++){
   let loss=0
   for(let k=0;k<6;k++)loss+=(touch[k]-votes[i][k])**2
   errors[i]+=.12*(Math.min(1,loss)-errors[i])
  }
  const fit=m.fit[bin]
  fit[0]*=.985;fit[1]*=.985
  for(let k=0;k<6;k++){
   fit[0]+=touch[k]*r.raw[k]
   fit[1]+=r.raw[k]**2
  }
  m.samples[bin]++
  if(!x.smell)return
  const hit=touch.some(Boolean)
  // Repeated safe exposures extinguish a response. Do not manufacture
  // another lesson from persistent soreness or a fading reaction.
  let best,peak=.48
  for(const link of m.links){
   const w=match(link.smell,x.smell)
   if(w>peak){peak=w;best=link}
  }
  if(hit){
   m.pulses++
   m.events.unshift({...x,y:touch.slice()})
   if(m.events.length>8)m.events.pop()
   if(!best)best={smell:x.smell,y:zeros()}
   else m.links.splice(m.links.indexOf(best),1)
   m.links.unshift(best)
   if(m.links.length>8)m.links.pop()
  }
  if(best)for(let k=0;k<6;k++)best.y[k]+=(hit?.71:.028)*(touch[k]-best.y[k])
  if(!hit)for(const e of m.events){
   const retention=1-.018*match(e.smell,x.smell)
   for(let k=0;k<6;k++)e.y[k]*=retention
  }
 }
 return {modes,hatch,features,predict,learn}
})()
if(typeof module!=='undefined')module.exports=Associations
