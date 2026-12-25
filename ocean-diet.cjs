'use strict'
// Isolated decision, with no clock advancement or intervention in a live sea.
process.env.COLONY_WIDTH='1440'
const F=require('./frontier'),P=require('./pond')
const w=F.start('delta','legacy')
for(const age of [179,180,700]){
 let chosen=0,offered=0
 for(const source of w.basins){
  const p=structuredClone(source),c=p.cells.find(c=>c.hunter)
  const pod=p.food.find(f=>f.pod)
  if(!c||!pod)throw Error('Missing predator or prey')
  p.cells=[c];p.food=[pod];p.web.shoal.fish=[]
  Object.assign(c,{x:1000,y:340,z:20,a:0,age})
  Object.assign(pod,{x:1008,y:340,z:20})
  const action=P.decide(p,c)
  if(action.meal===0)chosen++
  offered++
 }
 console.log({age,chosen,offered})
}
