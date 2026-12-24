'use strict'

// A dimensionless body oscillator and an online forecast head. Neither gets
// the age of the world, its period, or the next feeding time.
const MetaClock=(()=>{
 const tau=Math.PI*2,interval=8,horizon=120,lag=horizon/interval
 const cap=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
 const empty=()=>Array(8).fill(0)
 function stream(m){
  m.seed=(Math.imul(1664525,m.seed)+1013904223)>>>0
  return m.seed/4294967296
 }
 function inherit(c,seed,parent){
  const rng={seed:(seed^Math.imul(c.id,0x51ed270b))>>>0}
  const old=parent?.g.clock
  const gene=i=>old?cap(old[i]+.15*(stream(rng)-stream(rng)),0,1):stream(rng)
  c.g.clock=[gene(0),gene(1),gene(2)]
  const [rate,fade]=c.g.clock
  c.mind={seed:rng.seed,x:Math.cos(c.phase),y:Math.sin(c.phase),rate:.04+.31*rate,fade:.001+.029*fade,
   w:empty(),pending:[],records:[],start:empty(),forecast:.16,attempts:0,kept:0,spent:0,n:0,error:0}
 }
 function advance(c,sun){
  const m=c.mind
  // The two concentrations oscillate around a midpoint. Light pulls the
  // phase gently. Renormalize to avoid amplitude drift in long runs.
  const angle=tau/(260+280*c.g.sleep[3])+.012*c.g.clock[2]*(sun-m.y)*m.x
  const co=Math.cos(angle),si=Math.sin(angle)
  const x=co*m.x-si*m.y,y=si*m.x+co*m.y,r=Math.hypot(x,y)
  m.x=x/r;m.y=y/r
  c.phase=Math.atan2(m.y,m.x)
 }
 function features(c,on){
  const {x,y}=c.mind
  return [1,x,y,x*y*2,x*x-y*y,+on,Math.tanh(c.memory[0]),Math.tanh(c.memory.at(-1))]
 }
 function predict(w,x){
  let v=.16
  for(let i=0;i<w.length;i++)v+=w[i]*x[i]
  return cap(v,0,1)
 }
 function learn(w,x,label,rate,fade){
  const error=label-predict(w,x)
  let norm=0
  for(const v of x)norm+=v*v
  for(let i=0;i<w.length;i++)w[i]=cap((1-fade)*w[i]+rate*error*x[i]/norm,-2,2)
 }
 // Only score the later examples. Both rules start at the weights that
 // existed BEFORE any label in this block was seen. No validation updates.
 function validate(m,rate,fade){
  const w=m.start.slice(),split=Math.floor(m.records.length*2/3)
  let loss=0
  for(let i=0;i<m.records.length;i++){
   const {x,label}=m.records[i]
   if(i<split)learn(w,x,label,rate,fade)
   else loss+=(predict(w,x)-label)**2
  }
  return loss/(m.records.length-split)
 }
 function revise(m){
  if(m.records.length<15)return 0
  const rate=cap(m.rate*2**(stream(m)*2-1),.01,.85)
  const fade=cap(m.fade*2**(stream(m)*2-1),.0001,.12)
  const baseline=validate(m,m.rate,m.fade),proposal=validate(m,rate,fade)
  const accepted=proposal+.0001<baseline
  const fee=.16+.012*m.records.length
  m.last={baseline,proposal,accepted,rate,fade,count:m.records.length,fee}
  m.attempts++;m.spent+=fee
  if(accepted){m.rate=rate;m.fade=fade;m.kept++}
  // The candidate weights are discarded. Only the learning rule changes.
  m.records=[];m.start=m.w.slice()
  return fee
 }
 function observe(c,on,adaptive){
  const m=c.mind
  if(c.age%interval)return null
  const old=m.pending.length===lag?m.pending.shift():null
  const x=c.asleep?null:features(c,on)
  let loss=null
  if(old&&x){
   const label=+on
   loss=(old.value-label)**2
   m.n++;m.error+=loss
   if(adaptive&&m.records.length>=96){m.records=[];m.start=m.w.slice()}
   if(adaptive)m.records.push({x:old.x,label})
   learn(m.w,old.x,label,m.rate,m.fade)
  }
  if(x)m.forecast=predict(m.w,x)
  m.pending.push(x?{x,value:m.forecast}:null)
  return loss
 }
 function update(c,on,adaptive,wasAsleep){
  const fee=adaptive&&c.asleep&&!wasAsleep?revise(c.mind):0
  const loss=observe(c,on,adaptive)
  return {fee,loss}
 }
 return {inherit,advance,observe,validate,revise,update,features,predict,horizon,interval}
})()
if(typeof module!=='undefined')module.exports=MetaClock
