'use strict'

// Four beds per region. The day/night relationship is shared across
// basins in a sea. Neither the calendar nor the bed index enters a brain.
const LivingReef=(()=>{
 const browser=typeof module==='undefined'
 const H=browser?Habitat:require('./habitat')
 const R=browser?Regions:require('./regions')
 const width=browser?TankWidth:require('./tank-width')
 const night=t=>+(t%400>=100&&t%400<300)
 const until=t=>200-(t+100)%200
 const open=(r,b,t)=>!(b.scent^b.deep^r.polarity^night(t))
 const wrap=(v,w)=>v-w*Math.round(v/w)
 function seed(s){
  let h=2166136261
  for(const ch of s)h=Math.imul(h^ch.charCodeAt(0),16777619)
  return h>>>0
 }
 function draw(r){
  r.state=(Math.imul(1664525,r.state)+1013904223)>>>0
  return r.state/4294967296
 }
 function build(p,polarity){
  const r={state:seed('beds/'+p.seed),polarity,since:p.t,beds:[],deliveries:0,meals:0,watch:0,strikes:0,kills:0}
  for(let zone=0;zone<6;zone++){
   // Permute the four positions independently so east or north is no shortcut.
   const slots=[0,1,2,3]
   for(let k=0;k<4;k++){
    const slot=slots.splice(Math.floor(draw(r)*slots.length),1)[0]
    const deep=k>>1,scent=k&1
    const cx=(zone%3+(slot%2+.5)/2)*width/3,cy=(zone<3?0:360)+(slot<2?90:270)
    let bed
    for(let j=0;j<320;j++){
     const x=cx+(draw(r)-.5)*width/3*(j<80?.32:.48)
     const y=cy+(draw(r)-.5)*(j<80?112:162),z=(deep?112:32)+12*(draw(r)-.5)
     const o={x,y,z}
     if(!H.clear(o,21)||H.ledges.resolve(p.ledges,o,21))continue
     if(r.beds.some(b=>(b.x-x)**2+(b.y-y)**2<86**2))continue
     bed={x,y,z,deep,scent,meals:0,deliveries:0}
     break
    }
    if(!bed)throw Error('No clear water for reef bed '+r.beds.length)
    r.beds.push(bed)
   }
  }
  return r
 }
 function enable(w){
  if(w.basins.some(p=>!p.plumes||!p.ledges||p.grounds))throw Error('Living Reef requires Combined with ordinary drift')
  const polarity=seed('reef/'+w.basins[0].seed)>>>31
  const reefs=w.basins.map(p=>p.reef86||build(p,polarity))
  w.basins.forEach((p,i)=>{p.reef86=reefs[i]})
  return w
 }
 // Reroute loose spawns in the same region. Never manufacture a meal,
 // extend its lifetime, touch a paid pod or replace a failed spawn.
 function settle(p,f){
  if(!f||f.site!=null||f.bud!=null||f.sifted!=null||f.hand||f.pod||f.mineral||f.kind>2||f.bed86!=null)return
  const r=p.reef86
  if(draw(r)>=.72)return
  const start=4*R.zone(f)+(draw(r)<.5?0:2)
  const id=start+(open(r,r.beds[start],p.t)?0:1),b=r.beds[id]
  const angle=draw(r)*2*Math.PI,radius=16*Math.sqrt(draw(r))
  const o={x:b.x+radius*Math.cos(angle),y:b.y+radius*Math.sin(angle),z:b.z+8*(draw(r)-.5)}
  if(R.zone(o)!==R.zone(f)||!H.clear(o,3)||H.ledges.resolve(p.ledges,o,3))return
  Object.assign(f,o,{bed86:id})
  b.deliveries++;r.deliveries++
 }
 function tick(p){
  const r=p.reef86
  // At the turn of the tide yesterday's uneaten particles drift away.
  if(night(p.t)!==night(p.t-1))for(const f of p.food)delete f.bed86
  for(const c of p.cells)if(c.hunter&&c.arms?.style===1){
   const shelter=p.predation&&cover(p,c,39)
   c.canopy86=!!shelter
   if(shelter)r.watch++
  }
 }
 function cover(p,c,range){
  let best=range*range,spot
  for(const b of p.reef86.beds){
   if(open(p.reef86,b,p.t))continue
   const x=wrap(b.x-c.x,width),y=wrap(b.y-c.y,720),z=b.z-c.z
   const d=x*x+y*y+z*z
   if(d>=best||H.blocked(c,x,y,x*x+y*y,z,p.ledges))continue
   best=d;spot={x,y,z,d}
  }
  return spot
 }
 // A constant local fragrance. Opposite beds smell alike across
 // the transition. The same sluggish nose filters it as any other plume.
 function perfume(p,c,water){
  for(const b of p.reef86.beds){
   const x=wrap(c.x-b.x,width)
   if(Math.abs(x)>91)continue
   const y=wrap(c.y-b.y,720)
   const f=1-(x*x+y*y+3*(c.z-b.z)**2)/(91*91)
   if(f>0)water[b.scent]+=.85*f*f
  }
 }
 function harvest(p,f){
  p.reef86.beds[f.bed86].meals++
  p.reef86.meals++
 }
 return {open,night,until,enable,settle,tick,cover,perfume,harvest}
})()
if(typeof module!=='undefined')module.exports=LivingReef
