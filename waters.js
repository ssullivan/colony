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
   for(const c of p.cells)c.mouth.lessons=[]
  }
  return w
 }
 function coating(sys,substrate,base){
  return sys.mask&(1<<substrate)?1-base:base
 }
 // A single sensory feature, the slowly adapting detritus receptor.
 // Neither the basin nor the substrate is passed to the predictor.
 function recall(lessons,odor,mode){
  let evidence=0,total=0
  for(let j=0;j<lessons.length;j++){
   const e=lessons[j],distance=mode==='pooled'?0:(odor-e.odor)/.14
   const weight=e.share*Math.exp(-.5*distance*distance-j/10)
   const mild=1-e.b*.5
   total+=weight*mild*e.signal
   evidence+=weight*Math.abs(mild)
  }
  const slope=mode==='fixed'?1:Math.tanh(.14+(mode==='naive'?0:2.5*total))
  return {slope,evidence}
 }
 function decide(lessons,odor,mode,b,hunger,prior){
  const {slope,evidence}=recall(lessons,odor,mode)
  const taste=slope*(1-.5*b),threshold=-.06-.26*hunger
  const score=.75*taste+.25*prior
  return {odor,slope,evidence,taste,threshold,score,spit:score<threshold}
 }
 function learn(m,r,share,signal){
  if(r.odor==null||r.sample==null||share<=0)return
  m.lessons.unshift({odor:r.odor,b:r.sample,signal,share})
  if(m.lessons.length>16)m.lessons.pop()
 }
 return {names,enable,coating,decide,learn,recall}
})()
if(typeof module!=='undefined')module.exports=Waters
