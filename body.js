'use strict'

// Physics owns the true depth, dissolved oxygen and internal reserve.
// The nervous system gets delayed receptor responses in relative units.
const Body=(()=>{
 const nociception=typeof module==='undefined'?(typeof Pain==='undefined'?null:Pain):require('./pain')
 const kelp=typeof module==='undefined'?(typeof Kelp==='undefined'?null:Kelp):require('./kelp')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const sea=typeof module==='undefined'?Sea:require('./sea')
 const clamp=x=>Math.max(0,Math.min(1,x))
 const signal=x=>Math.round(64*clamp(x))/64
 // Hydrostatic pressure grows linearly. Receptor response saturates.
 const pressure=z=>signal(2*z/(180+z))
 function hatch(p,c,parent){
  let seed=(p.physiology.seed^Math.imul(c.id,0x56b2da1b))>>>0
  function draw(){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   return seed/4294967296
  }
  const nerves=Array.from({length:24},(_,i)=>{
   const old=parent?.body.nerves[i]
   return old?[draw()<.04?Math.floor(4*draw()):old[0],Math.max(-1,Math.min(1,old[1]+.08*(draw()-draw())))]:
    [i%4,(draw()-.5)*.46]
  })
  c.body={nerves,pressure:pressure(c.z),change:0,hunger:signal(1-c.e/118),breath:0,
   distress:0,phase:draw()*2*Math.PI,vx:0,vy:0}
 }
 function enable(p){
  if(!p.sea||p.physiology)return p
  p.physiology={seed:(p.state^0x66510823)>>>0,since:p.t,pumping:0,strain:0,ticks:0}
  for(const c of p.cells){
   hatch(p,c)
   // Retain old route memories in the new pressure coordinate system.
   for(const site of Object.values(c.sites||{}))site.z=180*pressure(site.z??c.z)
  }
  return p
 }
 function currents(b){
  const senses=[2*b.pressure-1,b.change,b.breath,b.distress]
  return b.nerves.map(([i,w])=>w*senses[i])
 }
 // Quadratic drag plus more resistance across the flanks. The implicit
 // speed update keeps a steady straight stroke at its target speed.
 function coast(b,heading,speed){
  const x=Math.cos(heading),y=Math.sin(heading)
  const lateral=.42*(b.vy*x-b.vx*y)
  const thrust=(.065+.11*Math.abs(speed))*speed
  const u=b.vx+lateral*y+x*thrust,v=b.vy-lateral*x+y*thrust
  const drag=(1.065+Math.sqrt(1.065**2+.44*Math.hypot(u,v)))/2
  b.vx=u/drag;b.vy=v/drag
 }
 function propel(p,c,speed){
  const b=c.body
  coast(b,c.a,speed)
  if(p.forest){
   const drag=1-.17*kelp.density(p,c)
   b.vx*=drag;b.vy*=drag
  }
  translate(p,c,true)
 }
 function translate(p,c,advect){
  const {x,y,body:b}=c
  const vx=b.vx,vy=b.vy
  reef.drift(p,c,7,b.vx,b.vy,advect)
  // Remove momentum into the contact normal, retaining tangential motion.
  if(c.z<120)return
  for(const [rx,ry,r] of reef.tiles[reef.index(c.x,c.y)].near){
   const dx=c.x-rx,dy=c.y-ry,d=dx*dx+dy*dy
   if(d>(r+7.1)**2||!d)continue
   const inward=Math.min(0,(dx*b.vx+dy*b.vy)/d)
   if(c.pain&&inward<0)nociception.strike(c,-dx,-dy,0,-inward*Math.sqrt(d))
   b.vx-=dx*inward;b.vy-=dy*inward
  }
  if(c.x===x&&c.y===y)b.vx=b.vy=0
  // At a seam the final projection can leave momentum pointing back
  // through the first stone. Only constrain stones actually penetrated
  // by the proposed stroke. A single face still permits sliding.
  if(b.vx!==vx||b.vy!==vy)for(const [rx,ry,r] of reef.tiles[reef.index(c.x,c.y)].near){
   if((x+vx-rx)**2+(y+vy-ry)**2>=(r+7)**2)continue
   if((c.x-rx)*b.vx+(c.y-ry)*b.vy< -1e-5*(r+7)){b.vx=b.vy=0;break}
  }
 }
 function exchange(p,c,a,effort,vent){
  const b=c.body,sys=p.physiology
  const old=b.pressure
  b.pressure+=.24*(pressure(c.z)-old)
  b.change+=.34*(Math.tanh(65*(b.pressure-old))-b.change)
  b.hunger+=.13*(signal(1-c.e/118-.22*(c.gut?.full??0))-b.hunger)
  const demand=.0021+.001*a.thrust**2+.00135*effort**2+.00038*b.breath**2
  const oxygen=clamp(p.sea.oxygen[sea.index(c)]+.17*vent)
  const need=clamp(.74*clamp((.65-oxygen)/.56)+.85*clamp((.68-c.air)/.58))
  // Gill chemoreflex rises quickly, then subsides more slowly in good water.
  b.breath+=(need>b.breath ? .18:.055)*(signal(need)-b.breath)
  b.phase=(b.phase+.24+.47*b.breath)%(Math.PI*2)
  const uptake=Math.min(.007,oxygen*.0065*(1+.86*b.breath))
  const capacity=.65+1.5*c.diving[2]
  const absorbed=Math.min(uptake,demand+(1-c.air)*capacity)
  c.air=clamp(c.air+(absorbed-demand)/capacity)
  p.sea.demand[sea.index(c)]+=.32*absorbed
  p.sea.respiration+=.32*absorbed
  const pain=signal((.45-c.air)/.39)
  b.distress+=(pain>b.distress ? .10:.045)*(pain-b.distress)
  const cost=.014*b.breath**2
  c.e-=cost
  sys.pumping+=cost;sys.strain+=b.distress;sys.ticks++
 }
 return {enable,hatch,pressure,currents,coast,propel,translate,exchange}
})()
if(typeof module!=='undefined')module.exports=Body
