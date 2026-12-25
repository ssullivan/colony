'use strict'
// A moving optical field over patches of fine sediment. Horizontal
// visibility depends on local concentration. Light integrates the layer above.
const ShoalWater=(()=>{
 const width=typeof module==='undefined'?TankWidth:require('./tank-width'),tau=2*Math.PI
 const wrap=(x,w)=>x-w*Math.round(x/w)
 function patch(x,y,phase,period=72,speed=1.15,strength=1.14){
  return {x,y,phase,period,speed,strength}
 }
 function enable(w){
  // Independent of which side of a split reef is closed.
  const beds=[[[352,435],[744,344]],[[545,255],[202,485]],[[392,346],[710,515]],
   [[152,565],[748,95]],[[258,330],[719,292]]]
  for(const [i,p] of w.basins.entries()){
   const sites=beds[i].slice()
   if(width>960)sites.push([1160,180+90*i])
   p.shallows=sites.map(([x,y],j)=>patch(x,y,p.sea.phase+j*2.1,58+(i*11+j*17)%40,
    (j%2?-1:1)*(1+i*.09),1.1+.09*(i%3)))
  }
  return w
 }
 function density(fields,t,o){
  let sum=0
  for(const b of fields){
   const dx=wrap(o.x-b.x,width),dy=wrap(o.y-b.y,720)
   const r=(dx/184)**2+(dy/147)**2
   if(r>=1)continue
   const phase=b.phase+tau*(t-dx/b.speed)/b.period+.56*Math.sin(dy/32)
   sum+=b.strength*(1-r)**2*(.5+.5*Math.cos(phase))
  }
  return sum
 }
 // Relative concentration increases linearly toward the bottom.
 function opacity(fields,t,o){return density(fields,t,o)*(.62+o.z/200)}
 function light(fields,t,o){return Math.exp(-density(fields,t,o)*(.62+o.z/400)*o.z/180)}
 return {patch,enable,density,opacity,light}
})()
if(typeof module!=='undefined')module.exports=ShoalWater
