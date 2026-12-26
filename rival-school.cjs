'use strict'
// Controlled weight transplants. Both contact trials use the actual pond
// resolver. Reset every other state, including injury and digestive packets.
const {ocean}=require('./rival-study.cjs'),R=require('./rivals'),P=require('./pond')
const assert=require('node:assert/strict')
function setup(){
 const b=ocean('delta','learn').basins[0]
 const p=structuredClone({...b,cells:b.cells.filter(c=>c.hunter),food:[]})
 p.web.shoal.fish=[]
 const [h,o]=p.cells
 Object.assign(h,{x:1000,y:340,z:90,age:400,a:0})
 Object.assign(h.arms,{power:.94,spines:0})
 h.morph100.build=.9
 Object.assign(o,{x:1010,y:340,z:90,age:230,a:0})
 Object.assign(o.arms,{power:.35,spines:0})
 o.morph100.build=.55
 // Use the same combat draw on both sides of the comparison.
 p.race.state=1
 return p
}
function lesson(base,weights,style,spines){
 const p=structuredClone(base),[h,o]=p.cells
 h.rival.w=structuredClone(weights)
 o.arms.style=style;o.arms.spines=spines
 P.step(p)
 assert.equal(h.rival.last.outcome,spines?'Strike repelled':'Caught rival')
 return h.rival.w
}
function pass(base,weights){
 const p=structuredClone(base),[h,o]=p.cells
 h.rival.w=structuredClone(weights)
 Object.assign(o,{age:310,x:1050})
 o.arms.style=1
 // A held view for twelve decisions. No strike, food or approach.
 for(let i=0;i<12;i++){
  const a=P.decide(p,h)
  R.finish(p,h,a)
 }
 return h.rival.w
}
function line(p,weights,style,d){
 const [h,o]=p.cells
 o.x=h.x+d;o.age=310;o.arms.style=style;o.arms.spines=0
 h.rival.w=weights
 const q=P.decide(p,h).rival108
 assert(q)
 return {choice:q.choice,range:q.s.range,size:q.s.size,scores:q.scores}
}
function school(){
 const p=setup(),blank=p.cells[0].rival.w
 const test=structuredClone(p),tests=[]
 for(const [name,win,loss] of [['regular',2,0],['reverse',0,2]]){
  const gentle=pass(p,blank)
  const fed=lesson(p,gentle,win,0)
  const hurt=lesson(p,fed,loss,1)
  for(const d of [26,32,40,45,54,58,62,70,80])for(const style of [0,1,2]){
   const trials=[blank,gentle,fed,hurt].map(w=>line(test,w,style,d))
   tests.push({name,style,d,trials})
  }
 }
 return tests
}
if(require.main===module)console.log(JSON.stringify(school()))
module.exports={setup,lesson,pass,line,school}
