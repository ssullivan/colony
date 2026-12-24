'use strict'

// One receiver, two familiar patterns, and an identical novel warning.
// Both test copies start from the very same training history.
const MarkTrial=(()=>{
 const M=typeof module==='undefined'?Markings:require('./markings')
 const N=typeof module==='undefined'?Anemones:require('./anemones')
 const T=typeof module==='undefined'?TideTrial:require('./tide-trial')
 const S=typeof module==='undefined'?Social:require('./social')
 const ids=[-1,-2]
 function train(source,fish,n,swap=false,hidden=false){
  const p=T.tank(source,fish,'faces')
  for(const c of p.cells)N.hatch(c)
  const g={copies:[p],log:[]}
  for(let i=0;i<n;i++)for(const k of [0,1]){
   p.cells[1].id=ids[swap?1-k:k]
   // Rose stings. Honey is safe, but the same visible withdrawal can
   // result from an unrelated bump. The pupil checks both by touch.
   T.present(g,k,true,hidden,k===1)
   T.present(g,k,false)
  }
  return p
 }
 function test(p,id,mode='faces'){
  const q=structuredClone(p),[c,d]=q.cells
  q.anemones.mode=mode
  d.id=id
  const mark=M.pattern(id)
  const g={copies:[q],log:[]}
  T.present(g,2,true)
  const m=c.anemone.context.sources,last=m.last
  return {mark,...T.probe(q,2),...M.opinion(m,mark,c.age,S.traits(c).half),
   gain:last.gain,trust:last.trust,checks:m.pool.n}
 }
 function compare(source,c,n,mode='faces',swap=false,hidden=false){
  const p=train(source,c,n,swap,hidden)
  return ids.map(id=>test(p,id,mode))
 }
 return {ids,train,test,compare}
})()
if(typeof module!=='undefined')module.exports=MarkTrial
