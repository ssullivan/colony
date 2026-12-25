'use strict'

// Keep the hidden coating rule on the environment side. The learner
// receives only a remembered receptor reading and delayed gut feedback.
const Waters=(()=>{
 const names={local:'Scent memory',pooled:'One rule everywhere',naive:'Untrained response',fixed:'Strong fixed reflex'}
 function enable(w,mode='local'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown water memory mode')
  // Choose one of the six nonuniform assignments. Both sides of a
  // strait share the strains, even where the water mixes.
  let code=2166136261
  for(const c of w.basins[0].seed)code=Math.imul(code^c.charCodeAt(0),16777619)
  const mask=1+(code>>>0)%6
  for(const p of w.basins){
   if(p.waters)continue
   if(!p.tasting)throw Error('Start with contact tasting')
   p.waters={mode,mask,since:p.t}
   if(!p.t)for(const f of p.food)delete f.film
   for(const c of p.cells)c.mouth.coating=weights()
  }
  return w
 }
 function coating(sys,substrate,base){
  return sys.mask&(1<<substrate)?1-base:base
 }
 // A single sensory feature, the slowly adapting detritus receptor.
 // Neither the basin nor the substrate is passed to the predictor.
 // Thirteen overlapping odor neurons plus a constant pooled input.
 // L2 normalization gives equal one-shot learning at both boundaries.
 const weights=()=>({value:Array(14).fill(0),support:Array(14).fill(0)})
 function features(odor){
  const x=Array(14)
  let norm=0
  for(let i=0;i<13;i++){
   x[i]=Math.exp(-50*(odor-i/12)**2)
   norm+=x[i]*x[i]
  }
  for(let i=0;i<13;i++)x[i]/=Math.sqrt(norm)
  x[13]=1
  return x
 }
 function recall(w,odor,mode){
  let evidence=0,total=0
  const x=features(odor),pooled=mode==='pooled'
  for(let i=pooled?13:0;i<(pooled?14:13);i++){
   total+=x[i]*w.value[i]
   evidence+=x[i]*w.support[i]
  }
  const slope=mode==='fixed'?1:Math.tanh(.14+(mode==='naive'?0:2.5*total))
  return {slope,evidence}
 }
 function decide(w,odor,mode,b,hunger,prior){
  const {slope,evidence}=recall(w,odor,mode)
  const taste=slope*(1-.5*b),threshold=-.06-.26*hunger
  const score=.75*taste+.25*prior
  return {odor,slope,evidence,taste,threshold,score,spit:score<threshold}
 }
 function learn(m,r,share,signal){
  if(r.odor==null||r.sample==null||share<=0)return
  const {value,support}=m.coating,x=features(r.odor),mild=1-r.sample*.5
  for(let i=0;i<x.length;i++){
   value[i]=.904837*value[i]+x[i]*share*mild*signal
   support[i]=.904837*support[i]+x[i]*share*Math.abs(mild)
  }
 }
 return {weights,names,enable,coating,decide,learn,recall}
})()
if(typeof module!=='undefined')module.exports=Waters
