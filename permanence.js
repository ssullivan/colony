'use strict'
// Same shelf and same neural controller as the sea. A calm teaching
// shelf removes currents, appetite and other swimmers from the test.
const Permanence=(()=>{
 const N=typeof module==='undefined'?Nests:require('./nests')
 const B=typeof module==='undefined'?Builder:require('./builder')
 function test(mode='builder',taken=false,start=0,offset=.4){
  const b={x:220,y:210,top:44},angle=B.gate(start)+1.48
  const c={x:b.x,y:b.y,z:62,a:angle+offset,g:[.5],pitch:0,age:220,e:100,id:1,body:{breath:0,hunger:.1},vz:0}
  const p={cells:[c],state:2,forest:{beds:[b]},t:start}
  N.enable({basins:[p]},mode)
  const s=p.nests,o=s.objects[1],m=c.nest
  s.objects=[o]
  Object.assign(o,{x:b.x+36*Math.cos(angle),y:b.y+36*Math.sin(angle)})
  const frames=[]
  for(let t=0;t<=22;t++){
   p.t=start+t
   if(t===1&&taken)s.objects=[]
   const a={range:80,turn:0,thrust:0,dive:0,meal:-1}
   N.plan(p,c,a)
   const covered=B.covered(p.t,o.x-b.x,o.y-b.y)&&Math.hypot(o.x-c.x,o.y-c.y)>21
   N.commit(p,c,a)
   const focus=m.builder.focus
   frames.push({x:c.x-b.x,y:c.y-b.y,angle:c.a,phase:B.gate(p.t),t,
    target:[o.x-b.x,o.y-b.y],covered,absent:t>0&&taken,
    point:focus?[focus.x+c.x-b.x,focus.y+c.y-b.y]:null,
    hidden:!!focus?.age,empty:!!a.builder.empty,recognized:!!a.builder.seenAgain,
    grip:m.load!=null,motor:[a.turn,a.thrust,a.dive]})
   if(m.load!=null||a.builder.empty)break
   c.a+=a.turn*.36
   c.x+=2.6*a.thrust*Math.cos(c.a);c.y+=2.6*a.thrust*Math.sin(c.a)
   N.follow(p,c)
  }
  return frames
 }
 return {test}
})()
if(typeof module!=='undefined')module.exports=Permanence
