'use strict'
// A level, current-free teaching shelf. Reuse the pond's policies, mouth
// contacts, object states and feedback. Only the swimming body is reduced.
const NestPractice=(()=>{
 const N=typeof module==='undefined'?Nests:require('./nests')
 function bout(need,mode,speed=1,prior=0,angle=0,record=true){
  const site={x:220,y:210,top:44}
  const c={x:220,y:210,z:62,a:angle,g:[.5],pitch:0,age:220,e:100,id:1,body:{breath:0,hunger:.1},vz:0}
  const p={cells:[c],state:need-2,forest:{beds:[site]},t:0}
  N.enable({basins:[p]},mode)
  const s=p.nests,m=c.nest,frames=[]
  m.inhibit=prior
  let first=null,signal=0,bias=prior,until=0
  for(let t=1;t<=480;t++){
   p.t=t
   N.tick(p)
   const a={range:80,turn:0,thrust:0}
   if(!until)N.plan(p,c,a)
   if(!until)bias=m.inhibit
   const previous=m.attempts
   N.commit(p,c,a)
   if(m.attempts>previous)first??=m.placed
   if(m.success&&!until)until=t+10
   if(a.placement!=null)signal=a.placement
   else if(!until)signal=mode==='timer'?m.start==null?0:1-Math.exp(-(t-m.start)/100):mode==='blank'?0:m.trace
   c.a+=a.turn*.36
   const stride=2.6*speed*a.thrust*(a.stride??1)
   c.x+=stride*Math.cos(c.a);c.y+=stride*Math.sin(c.a)
   N.follow(p,c)
   if(record)frames.push({t,x:c.x-220,y:c.y-210,a:c.a,load:m.load,placed:m.placed,secure:!!m.success,
    what:s.log[0]?.what||'is looking for a shell',bias,signal,
    shells:s.objects.map(o=>[o.x-220,o.y-210,o.bed!=null])})
   if(t===until)break
  }
  return {frames,first,bias:m.inhibit,placed:m.placed,secure:m.success>0,attempts:m.attempts,t:p.t}
 }
 return {bout}
})()
if(typeof module!=='undefined')module.exports=NestPractice
