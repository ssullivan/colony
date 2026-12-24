'use strict'
// A level, current-free teaching shelf. Reuse the pond's policies, mouth
// contacts, object states and feedback. Only the swimming body is reduced.
const NestPractice=(()=>{
 const N=typeof module==='undefined'?Nests:require('./nests')
 // Move one existing piece while the swimmer has its second shell in
 // its mouth. Only the environment is edited. No event goes to the fish.
 function disturb(s,change){
  const b=s.sites[0],first=s.objects.find(o=>o.bed===0)
  if(!first)throw Error('No first shell on the teaching shelf')
  if(change==='take'){
   first.x=b.x-39;first.y=b.y;first.bed=null
  }else if(change==='add'||change==='shift'){
   const spare=change==='shift'?first:s.objects.find(o=>o.bed==null&&o.held==null)
   const a=Math.atan2(first.y-b.y,first.x-b.x)+Math.PI
   spare.x=b.x+10*Math.cos(a);spare.y=b.y+10*Math.sin(a);spare.bed=0
  }else if(change!=='none')throw Error('Unknown change to the shelf')
 }
 function bout(need,mode,speed=1,prior=0,angle=0,record=true,change='none'){
  const site={x:220,y:210,top:44}
  const c={x:220,y:210,z:62,a:angle,g:[.5],pitch:0,age:220,e:100,id:1,body:{breath:0,hunger:.1},vz:0}
  const p={cells:[c],state:need-2,forest:{beds:[site]},t:0}
  N.enable({basins:[p]},mode)
  const s=p.nests,m=c.nest,frames=[]
  m.inhibit=prior
  const decisions=[]
  const support=()=>s.objects.filter(o=>o.bed===0).length
  let first=null,signal=0,bias=prior,until=0,away=null,look=null
  for(let t=1;t<=480;t++){
   p.t=t
   N.tick(p)
   const a={range:80,turn:0,thrust:0}
   if(!until)N.plan(p,c,a)
   if(!until)bias=m.inhibit
   const previous=m.attempts
   // Read-only replay of the animal's local view before the action.
   const before=record&&a.grip?.drop&&s.observations?
    {prior:m.image?.slice(),view:N.glimpse(p,c,s.sites[0],a.range)}:null
   N.commit(p,c,a)
   if(s.lifts===2&&m.load!=null&&!away){
    away=t
    disturb(s,change)
   }
   if(a.placement!=null){
    if(before)look={...before,...m.look,t}
    decisions.push({t,placed:m.placed,support:support(),attempt:m.attempts>previous,signal:a.placement,
     bias,lost:m.look?.lost??0,found:m.look?.found??0,remembered:m.look?.remembered??0})
   }
   if(m.attempts>previous)first??=m.placed
   if(m.success&&!until)until=t+10
   if(a.placement!=null)signal=a.placement
   else if(!until)signal=mode==='timer'?m.start==null?0:1-Math.exp(-(t-m.start)/100):mode==='blank'?0:m.trace
   c.a+=a.turn*.36
   const stride=2.6*speed*a.thrust*(a.stride??1)
   c.x+=stride*Math.cos(c.a);c.y+=stride*Math.sin(c.a)
   N.follow(p,c)
   if(record)frames.push({t,x:c.x-220,y:c.y-210,a:c.a,load:m.load,placed:m.placed,secure:!!m.success,
    look,away,support:support(),what:s.log[0]?.what||'is looking for a shell',bias,signal,
    shells:s.objects.map(o=>[o.x-220,o.y-210,o.bed!=null])})
   if(t===until)break
  }
  return {frames,first,away,decisions,bias:m.inhibit,placed:m.placed,secure:m.success>0,attempts:m.attempts,t:p.t}
 }
 return {bout,disturb}
})()
if(typeof module!=='undefined')module.exports=NestPractice
