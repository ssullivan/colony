'use strict'

// Silvers are small, basin-resident forage fish. The optional six-cell
// predictor adds caution to local reflexes. They have their own census.
const Shoal=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const K=typeof module==='undefined'?Kelp:require('./kelp')
 const clamp=(x,n)=>Math.max(-n,Math.min(n,x))
 const wrap=(d,n)=>d>n/2?d-n:d< -n/2?d+n:d
 const horizon=12,fee=.0008
 function brain(seed,parent){
  let state=seed>>>0
  const draw=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/2147483648-1}
  // Inherit the input mixing and recurrent couplings only. Every learner
  // starts with an empty history and its own untrained output weights.
  const genes=Array.from({length:36},(_,i)=>parent?clamp(parent.genes[i]+.06*draw(),1):draw())
  return {genes,x:Array(6).fill(0),w:Array(6).fill(0),bias:-3,queue:[],alarm:0,risk:0,
   rate:.05,lessons:0,positives:0,caution:0}
 }
 // A silver keeps its own history of how often a hunter reappeared.
 // Index 4 means never seen, including a fish just born.
 const gapIndex=gap=>gap==null?4:gap<=3?0:gap<=12?1:gap<=48?2:3
 const modes=['learn','mute','rate','pooled','elapsed']
 function forecast(m,mode){
  if(mode==='rate')return m.rate
  if(mode==='pooled')return m.pooled
  if(mode==='elapsed')return m.elapsed
  return m.risk
 }
 function predict(m,s,signals){
  const danger=signals[0]>0
  // Start this extra memory empty on a v55.1 save. Preserve pending
  // lessons exactly, without assigning them to an invented age bin.
  m.windows??=Array.from({length:5},()=>({n:0,hits:0}))
  m.gap=danger?0:m.gap==null?null:m.gap+1
  m.alarm=danger?horizon:Math.max(0,m.alarm-1)
  if(m.queue.length===horizon){
   const past=m.queue.shift()
   // Score only forecasts made with no hunter in sight. A sighting
   // between then and now is the teacher. A killed fish cannot update.
   if(past){
    const y=+(m.alarm>0),delta=y-past.risk
    m.lessons++;m.positives+=y
    s.lessons++;s.positives+=y;s.error+=delta*delta;s.reference+=(y-past.rate)**2
    if(past.slot!=null){
     const w=m.windows[past.slot]
     w.n++;w.hits+=y
     const scores=s.scores??={n:0,hits:0,net:0,rate:0,pooled:0,elapsed:0}
     scores.n++;scores.hits+=y
     scores.net+=delta*delta
     scores.rate+=(y-past.rate)**2
     scores.pooled+=(y-past.pooled)**2
     scores.elapsed+=(y-past.elapsed)**2
    }
    m.rate+=.03*(y-m.rate)
    m.bias=clamp(m.bias+.085*delta,6)
    for(let i=0;i<6;i++)m.w[i]=clamp(.999*m.w[i]+.10*delta*past.x[i],3)
   }
  }
  const g=m.genes,prev=m.x
  let value=m.bias
  m.x=prev.map((old,i)=>{
   const j=i*6
   let v=.84*old+.23*g[j+4]*prev[(i+5)%6]+.19*g[j+5]*prev[(i+1)%6]
   for(let k=0;k<4;k++)v+=g[j+k]*signals[k]
   const next=Math.tanh(v)
   value+=next*m.w[i]
   return next
  })
  m.risk=1/(1+Math.exp(-value))
  const slot=gapIndex(m.gap),w=m.windows[slot]
  // The lifetime estimate has a 5% prior. Sparse windows borrow
  // eight observations at the fish's own lifetime estimate.
  m.pooled=(1+m.positives)/(20+m.lessons)
  m.elapsed=(w.hits+8*m.pooled)/(w.n+8)
  m.queue.push(danger?null:{x:m.x,risk:m.risk,rate:m.rate,slot,pooled:m.pooled,elapsed:m.elapsed})
  // Reflexes keep priority during a sighting. A high forecast favours
  // holding near the school or cover over chasing a visible copepod.
  m.caution=danger||s.mode==='mute'?0:Math.max(0,Math.min(1,(forecast(m,s.mode)-.1)*3))
  return m.caution
 }
 function hatch(s,at,e,a){
  const id=-(s.founders+s.births)
  const c={silver:true,id,x:at.x,y:at.y,z:at.z,a,vz:0,e,age:0,rest:0,next:180,arms:{pattern:.16}}
  if(s.mode)c.mind=brain(s.seed^Math.imul(id,0x91c0af13),at.mind)
  s.fish.push(c)
 }
 function seed(p,web,mode){
  const s=p.web.shoal={fish:[],founders:0,births:0,deaths:0,eaten:0,bites:0,grouped:0,ticks:0}
  if(modes.includes(mode))Object.assign(s,{mode,seed:p.sea.state,lessons:0,positives:0,error:0,reference:0,hesitations:0})
  p.web.pods.silver=0
  for(let i=p.food.length-1;i>=0&&s.founders<6;i--){
   const f=p.food[i]
   if(f.pod||f.mineral||f.site!=null||f.bud!=null||f.sifted!=null||f.hand)continue
   p.food.splice(i,1)
   s.founders++
   hatch(s,f,web.price(f),s.founders*2.4)
  }
 }
 function see(p,c,o,limit){
  const x=wrap(o.x-c.x,lakeWidth),y=wrap(o.y-c.y,720),z=o.z-c.z,d=x*x+y*y+z*z
  if(d>=limit*limit||H.blocked(c,x,y,x*x+y*y,z,p.ledges))return
  return {x,y,z,r:Math.sqrt(d),o}
 }
 function nearest(p,c,list,limit,filter){
  let best
  for(const o of list)if(filter(o)){
   const sight=see(p,c,o,best?.r??limit)
   if(sight)best=sight
  }
  return best
 }
 function steer(p,c){
  const search=p.patient&&p.predation&&(typeof module==='undefined'?Patient:require('./patient'))
  const sensed=search&&search.perceive(p,c,see,(typeof module==='undefined'?Arms:require('./arms')).lit)
  const threat=sensed?sensed.threat:p.predation&&nearest(p,c,p.cells,74,o=>o.hunter)
  const light=sensed?.light
  const distrust=search?search.caution(p,c,light,!!threat):0
  const meal=!c.rest&&nearest(p,c,p.food,90,o=>o.pod&&!o.pod.mysid)
  let x=0,y=0,z=0,count=0
  for(const n of p.web.shoal.fish){
   if(c===n)continue
   const peer=see(p,c,n,95)
   if(!peer)continue
   const weight=peer.r<14?-.34:.021
   x+=peer.x*weight+Math.cos(n.a)
   y+=peer.y*weight+Math.sin(n.a)
   z+=peer.z*weight
   count++
  }
  if(count){x/=count;y/=count;z/=count}
  const s=p.web.shoal
  const cover=!threat&&(!meal||c.mind)?K.glimpse(p,c,95)[0]:null
  const caution=c.mind?predict(c.mind,s,[threat?1:0,meal?1-meal.r/90:0,Math.min(1,count/4),cover?1:0]):0
  const investigate=light&&!threat&&!c.rest&&(!meal||light.r<meal.r)
  const target=threat||(investigate?light:meal)
  if(investigate)p.patient[distrust>.5?'avoided':'drawn']++
  if(target){
   const weight=(threat?-5:3.5*(1-.94*caution)*(investigate?1-2*distrust:1))/Math.max(1,target.r)
   x+=target.x*weight;y+=target.y*weight;z+=target.z*weight
   if(meal&&!investigate&&caution){
    s.hesitations++
    if(cover){
     const angle=c.a+Math.atan2(cover.side,cover.front)
     x+=2*caution*Math.cos(angle);y+=2*caution*Math.sin(angle)
    }
   }
  }else{
   const angle=c.a+(cover?Math.atan2(cover.side,cover.front):.18*Math.sin(.071*p.t+c.id))
   x+=Math.cos(angle);y+=Math.sin(angle)
  }
  const delta=Math.atan2(y,x)-c.a
  return {a:c.a+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),.39),
   vz:.68*c.vz+.32*clamp(z,1.35),speed:threat?3.1:investigate||meal?2.25-1.4*caution:1.42,
   bite:!threat&&meal&&meal.r<10?meal.o:null,grouped:count>0}
 }
 function step(p,web){
  const s=p.web.shoal
  // All neighbours are sampled before anyone moves. Only one mouth
  // can remove a given copepod. A newborn waits for the next tick.
  const actions=s.fish.map(c=>steer(p,c))
  for(let j=actions.length-1;j>=0;j--){
   const c=s.fish[j],a=actions[j]
   s.ticks++;s.grouped+=+a.grouped
   if(c.rest)c.rest--
   if(a.bite){
    const k=p.food.indexOf(a.bite)
    if(k>=0){
     p.food.splice(k,1)
     const body=web.price(a.bite),gain=Math.min(.62*body,32)
     c.e+=gain;c.rest=44
     web.debris(p,c,body-gain,'waste')
     p.web.pods.silver++;s.bites++
    }
   }
   c.a=a.a;c.vz=a.vz
   const z=c.z
   c.z=Math.max(4,Math.min(176,z+c.vz+(p.liquid?H.fluid(p,c).z:0)))
   if(!H.clear(c,4))c.z=z
   H.drift(p,c,4,a.speed*Math.cos(c.a),a.speed*Math.sin(c.a))
   if(p.ledges)H.ledges.resolve(p.ledges,c,4)
   c.age++
   const burn=Math.min(c.e,.028+.007*(a.speed*a.speed+c.vz*c.vz)+(c.mind?fee:0))
   web.respire(p,c,burn);c.e-=burn
   if(c.e<=0||c.age>=1600){
    web.debris(p,c,c.e,'carcasses');s.deaths++;s.fish.splice(j,1)
   }else if(c.age>=c.next&&c.e>=76&&s.fish.length<18){
    c.e-=36;c.next=c.age+180
    web.respire(p,c,2)
    s.births++;hatch(s,c,34,c.a+Math.PI)
   }
  }
 }
 function take(p,c,web){
  const s=p.web.shoal,i=s.fish.indexOf(c)
  if(i<0)return 0
  s.fish.splice(i,1);s.eaten++
  const gain=Math.min(38,c.e*.8)
  web.debris(p,c,c.e-gain,'carcasses')
  return gain
 }
 return {seed,step,take,brain,predict,horizon,fee,gapIndex,forecast,modes}
})()
if(typeof module!=='undefined')module.exports=Shoal
