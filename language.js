'use strict'

// A small inherited input projection and eleven output neurons surround
// either existing brain. There are no signal labels in the controller.
const Language=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const sea=typeof module==='undefined'?(typeof Sea==='undefined'?null:Sea):require('./sea')
 const social=typeof module==='undefined'?(typeof Social==='undefined'?null:Social):require('./social')
 const water=typeof module==='undefined'?Column:require('./column')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const types=['scent','sound','light']
 const names=['A','B','C','D','E','F','Low','Mid','High','Blue','Green','Violet']
 const colors=['#38daff','#ff5daa','#ffb841','#ff9788','#98ddff','#f5df79',
  '#ffe0a0','#ffb16d','#fe8f78','#73caff','#73ffc2','#d499ff']
 const speed=36,range=360
 const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
 const wrap=(v,w)=>v>w/2?v-w:v< -w/2?v+w:v
 const zeros=n=>Array(n).fill(0)
 const open=()=>({scent:true,sound:true,light:true})
 function hatch(p,c,parent){
  const l=p.language
  function rand(){
   l.state=(Math.imul(1664525,l.state)+1013904223)>>>0
   return l.state/4294967296
  }
  const genes=(n,scale,old)=>Array.from({length:n},(_,i)=>{
   if(!old)return (2*rand()-1)*scale
   return !p.assay&&rand()<.08?clamp(old[i]+.34*(rand()-rand()),-3,3):old[i]
  })
  const old=parent?.voice
  c.voice={gain:genes(12,.85,old?.gain),read:genes(3*18,.68,old?.read),
   send:genes(11*9,.68,old?.send),next:[p.t+Math.floor(rand()*18),p.t+Math.floor(rand()*18)]}
 }
 const context=()=>({n:0,target:0,threat:0,hungry:0})
 function enable(p){
  if(!p.column||p.language)return p
  p.language={state:(p.state^0xa5619d23)>>>0,since:p.t,send:open(),listen:open(),
   waves:[],recent:[],history:[],stats:Array.from({length:13},context),received:zeros(12),energy:0}
  while(p.field.length<6*water.N)p.field.push(0)
  for(const c of p.cells)hatch(p,c)
  return p
 }
 // Source position and pulse shape are frozen at launch. Receivers can
 // move through a wavefront. Light travels in one tick and reefs block it.
 function strength(c,e,t,sys){
  const age=t-e.t
  if(age<1||e.id===c.id)return 0
  const dx=wrap(e.x-c.x,lakeWidth),dy=wrap(e.y-c.y,720),dz=e.z-c.z
  const horizontal=dx*dx+dy*dy,d=Math.sqrt(horizontal+dz*dz)
  if(e.kind==='sound'){
   const k=age-1-Math.floor(d/speed)
   if(d>=range||k<0||k>=e.duration)return 0
   return e.power*(1-d/range)**(1+.4*e.band)
  }
  if(age>e.duration||d>=150||reef.blocked(c,dx,dy,horizontal,dz,sys))return 0
  return e.power*(1-d/150)**2
 }
 function receive(p,c,inputs,listener,listen){
  const attended=listener?zeros(6):null
  const l=p.language,v=c.voice
  const raw=zeros(12),direction=zeros(6)
  if(p.signals&&!l.deaf){
   if(l.listen.scent&&!p.muteScent){
    const i=water.sample(c)
    for(let k=0;k<6;k++)raw[k]=p.probeScent?.[k]??p.field[i+k*water.N]
   }
   for(const e of l.waves){
    if(!l.listen[e.kind])continue
    let level=strength(c,e,p.t,p.ledges)
    if(!level)continue
    const j=e.kind==='sound'?0:3
    const dx=wrap(e.x-c.x,lakeWidth),dy=wrap(e.y-c.y,720),dz=e.z-c.z
    const distance=Math.max(1,Math.sqrt(dx*dx+dy*dy+dz*dz))
    if(p.sea&&e.kind==='light')level*=sea.clarity(p,c,dx,dy,dz,distance)
    if(listen)listen(e,level)
    raw[6+j+e.band]+=level
    let gain=1
    if(listener&&level>=social.minimum){
     const info=social.observe(p,c,e,level,(dy*Math.cos(c.a)-dx*Math.sin(c.a))/distance,inputs[5],listener.context)
     gain+=.8*info.attention
     if(!listener.contact||level>listener.contact.level){
      if(info.meaning!=null){
       const q=v=>Math.round(32*v/distance)/32
       info.direction=[q(dx*Math.cos(c.a)+dy*Math.sin(c.a)),q(dy*Math.cos(c.a)-dx*Math.sin(c.a)),q(dz)]
      }
      listener.contact=info
     }
    }
    if(attended)attended[j+e.band]+=level*gain
    const f=level*gain/distance
    direction[j]+=f*(dx*Math.cos(c.a)+dy*Math.sin(c.a))
    direction[j+1]+=f*(dy*Math.cos(c.a)-dx*Math.sin(c.a))
    direction[j+2]+=f*dz
   }
  }
  const sense=raw.map((x,i)=>clamp((attended&&i>=6?attended[i-6]:x)*(1+v.gain[i]),0,1))
  for(const x of direction)sense.push(clamp(x,-1,1))
  for(let i=0;i<3;i++){
   let value=sense[i]
   for(let j=0;j<18;j++)value+=v.read[i*18+j]*sense[j]
   inputs[9+i]=clamp(value)
  }
  return raw
 }
 function encode(p,c,a,raw){
  const v=c.voice,l=p.language
  const x=a.hidden.map((h,i)=>a.deep?.features ? .5*(h+a.deep.features[i]):h)
  x.push(a.inputs[5],a.inputs[3]+a.inputs[4],a.inputs[1],1)
  function out(i){
   if(a.neural113)return a.neural113.voice[i]
   let y=0
   for(let j=0;j<9;j++)y+=v.send[i*9+j]*x[j]
   return Math.tanh(y)
  }
  const pulse=(kind,j,i)=>{
   if(!p.signals||!l.send[kind]||p.t<v.next[j])return null
   const power=out(i)
   if(power<.18)return null
   const band=Math.min(2,Math.floor(1.5*(1+out(i+1))))
   const duration=1+Math.floor(2.5*(1+out(i+2)))
   const rest=8+Math.round(19*(1+out(i+3)))
   return {kind,band,power,duration,rest,id:c.id,family:c.family,t:p.t,x:c.x,y:c.y,z:c.z}
  }
  if(!p.signals||!l.send.scent)a.emit=zeros(6)
  else for(let k=0;k<3;k++)a.emit.push(Math.max(0,out(k)))
  const sound=pulse('sound',0,3),light=pulse('light',1,7)
  let fee=0
  if(p.signals){
   if(l.listen.scent)fee+=.0012
   if(l.listen.sound)fee+=.0016
   if(l.listen.light)fee+=.001
   if(sound)fee+=.052*sound.power*sound.duration
   if(light)fee+=.036*light.power*light.duration
  }
  a.language={raw,sound,light,fee}
 }
 function begin(p){
  const l=p.language
  l.waves=l.waves.filter(e=>p.t-e.t<=e.duration+(e.kind==='sound'?9:0))
  l.history.push({t:p.t,sent:zeros(12),heard:zeros(12),n:0})
  if(l.history.length>120)l.history.shift()
 }
 function commit(p,c,a,batch){
  const l=p.language,{raw,sound,light,fee}=a.language
  const frame=l.history.at(-1)
  frame.n++
  c.e-=fee
  const sent=a.emit.concat(zeros(6))
  for(const e of [sound,light])if(e){
   const j=e.kind==='sound'?0:1
   sent[6+3*j+e.band]=e.power
   c.voice.next[j]=p.t+e.duration+e.rest
   batch.push(e)
  }
  c.voice.last={sent,raw,t:p.t}
  if(!p.signals)return
  const target=!a.route&&a.inputs[0]+a.inputs[1]+a.inputs[2]>.1
  const threat=p.predation&&!c.hunter&&a.inputs[3]+a.inputs[4]>.1
  const hungry=a.inputs[5]>.5
  const count=s=>{s.n++;s.target+=+target;s.threat+=+threat;s.hungry+=+hungry}
  count(l.stats[12])
  l.energy+=fee
  for(let k=0;k<12;k++){
   if(k<6)l.energy+=.006*sent[k]
   if(sent[k]>.1){frame.sent[k]++;count(l.stats[k])}
   if(raw[k]>.01){frame.heard[k]++;l.received[k]++}
  }
 }
 function finish(p,batch){
  const l=p.language
  l.waves.push(...batch)
  l.recent.push(...batch)
  if(l.recent.length>32)l.recent.splice(0,l.recent.length-32)
 }
 return {types,names,colors,speed,range,enable,hatch,strength,receive,encode,begin,commit,finish}
})()
if(typeof module!=='undefined')module.exports=Language
