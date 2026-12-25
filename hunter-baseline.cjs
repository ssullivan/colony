'use strict'
// The same 15 hunter bodies and crossing grid as the v90 study.
process.env.COLONY_WIDTH=1440
const F=require('./fitness-study.cjs'),T=require('./hunting-range')
const fish=F.setup('delta').basins.flatMap(p=>p.cells.filter(c=>c.hunter))
for(const mode of ['learn','absolute'])for(const n of [0,1,2,3,4,5,6,7,8,12]){
 let hits=0,count=0,lead=0
 for(const c of fish)for(const side of [1,-1]){
  const {w}=T.teach(c,side,n,mode)
  for(const distance of [26,29,32,35,38,41])for(const current of [.4,-.4])for(const cross of [-4,-2,-1,1,2,4]){
   const r=T.run(c,w,{distance,cross,current},'fixed',291)
   hits+=+r.hit;lead+=+(r.kind===2);count++
  }
 }
 console.log(mode,n,hits,lead,count)
}
