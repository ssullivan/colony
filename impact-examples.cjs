'use strict'
const data=require('./impact-study.cjs').dataset(),B=require('./impact-brain'),fs=require('node:fs')
const views=data.test.flatMap((s,i)=>s.events.map(e=>({...e,sea:i,...B.compare(e.x,e.cmd)})))
// Illustrations only. Select a successful move of each kind, then a
// missed strike and an intervention that introduced a strike.
const hurt=(e,i)=>e.paths[i][4][4]>0
const cases=[2,3,1,4,5,0,-1].map(k=>{
 const candidates=views.filter(e=>k<0?!hurt(e,0)&&hurt(e,e.pick):
  e.pick===k&&hurt(e,0)&&(!k||!hurt(e,k)))
 candidates.sort((a,b)=>k===0?a.predicted[0][4]-b.predicted[0][4]:(b.predicted[0][4]-b.predicted[b.pick][4])-(a.predicted[0][4]-a.predicted[a.pick][4]))
 const {predicted,pick,...e}=candidates[0]
 console.log(k,e.sea,e.id,e.t,pick,predicted[0][4],predicted[pick][4])
 return e
})
fs.writeFileSync('impact-examples.js',"'use strict'\nconst ImpactExamples="+JSON.stringify(cases)+"\nif(typeof module!=='undefined')module.exports=ImpactExamples\n")
