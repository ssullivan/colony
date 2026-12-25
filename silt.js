'use strict'

// Each column of water has a bed of loose grains and a hidden reserve
// of food. A fin stroke transfers grains into a moving parcel. Nothing
// comes back to the bed until the parcel settles, possibly elsewhere.
const Silt=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const sea=typeof module==='undefined'?Sea:require('./sea')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const kelp=typeof module==='undefined'?Kelp:require('./kelp')
 const across=lakeWidth/30
 const index=o=>Math.floor(o.x/30)+across*Math.floor(o.y/30)
 const center=i=>({x:(i%across+.5)*30,y:(Math.floor(i/across)+.5)*30,z:177})
 const n=across*24,lifetime=72,meal=.025,fee=.7
 const names={learn:'Learned sweep',fixed:'Random sweep',locked:'No sweep'}
 function enable(w,mode='learn'){
  if(!Object.hasOwn(names,mode))throw Error('Unknown sediment policy')
  for(const p of w.basins){
   if(p.silt)continue
   if(!p.imagination)throw Error('Sweeping needs action forecasts')
   let bits=(p.state^0x761ee12b)>>>0
   const draw=()=>((bits=(Math.imul(bits,1664525)+1013904223)>>>0)/4294967296)
   const patches=n+p.forest.beds.length
   p.silt={mode,since:p.t,sand:Array(patches).fill(1),cache:Array.from({length:patches},()=>draw()<.55?meal:0),
    clouds:[],recent:[],attempts:0,kelp:0,offered:0,preferred:0,lifted:0,settled:0,exposed:0,eaten:0,shared:0,restored:0}
   p.sea.silt=Array(sea.N).fill(0)
   for(const c of p.cells)extend(c.imagine)
  }
  return w
 }
 function extend(m){
  if(m.weights.length===540){
   m.weights.push(...Array(180).fill(0))
   m.tries.push(0)
  }
 }
 // A coarse contact receptor for loose grains. Neither the cache nor
 // true depth is an input to the policy.
 function patch(p,c){
  if(c.z>=161)return index(c)
  if(c.z<20)return -1
  for(let j=0;j<p.forest.beds.length;j++){
   const b=p.forest.beds[j]
   if(Math.abs(c.z-kelp.crown(b))<14&&(c.x-b.x)**2+(c.y-b.y)**2<b.radius**2)return n+j
  }
  return -1
 }
 function sense(p,c){
  const i=patch(p,c)
  if(i<0)return 0
  const strength=i<n?(c.z-160)/12:1-Math.abs(c.z-kelp.crown(p.forest.beds[i-n]))/14
  return Math.round(4*Math.min(1,p.silt.sand[i])*Math.min(1,strength))/4
 }
 function sweep(p,c,a){
  const bed=p.silt,i=patch(p,c)
  if(i<0)return
  if(i>=n)bed.kelp++
  c.e-=fee
  bed.attempts++
  const mass=Math.min(.58,bed.sand[i])
  if(mass<.1)return
  bed.sand[i]-=mass
  const dx=Math.cos(c.a),dy=Math.sin(c.a)
  const parcel={id:c.id,t:p.t,x:c.x,y:c.y,z:c.z,origin:c.z,dx:-dx,dy:-dy,age:0,mass}
  bed.clouds.push(parcel)
  bed.lifted+=mass
  const found=bed.cache[i]>=meal&&p.food.length+bed.pending.length<300
  if(found){
   // A released particle can drift, change nutritional value, expire,
   // or be intercepted. It cannot be eaten on the tick that exposed it.
   const f={x:(c.x+dx*8+lakeWidth)%lakeWidth,y:(c.y+dy*8+720)%720,z:c.z-3,
    kind:0,payload:26,sifted:c.id,siftedAt:p.t,expires:p.t+160}
   if(!reef.clear(f,3)||reef.blocked(c,dx*8,dy*8,64,-3)){f.x=c.x;f.y=c.y}
   if(p.ledges)reef.ledges.resolve(p.ledges,f,3)
   bed.pending.push(f)
   bed.cache[i]-=meal;bed.exposed++
  }
  bed.recent.unshift({t:p.t,id:c.id,i,x:c.x,y:c.y,z:c.z,found})
  if(bed.recent.length>16)bed.recent.pop()
 }
 function tick(p){
  const bed=p.silt
  bed.pending=[]
  if(bed.clouds.length){
   const cloud=p.sea.silt
   cloud.fill(0)
   for(let j=bed.clouds.length-1;j>=0;j--){
    const o=bed.clouds[j],age=++o.age
    const speed=2.9*Math.exp(-age/11)
    reef.drift(p,o,2,o.dx*speed,o.dy*speed)
    if(age>=lifetime){
     bed.sand[index(o)]+=o.mass;bed.settled+=o.mass
     bed.clouds.splice(j,1)
     continue
    }
    const t=age/lifetime
    o.z=Math.max(3,o.origin+(176-o.origin)*t*t-18*Math.sin(Math.PI*Math.sqrt(t)))
    if(!reef.clear(o,2))o.z=119
    const k=sea.index(o)
    cloud[k]+=2.4*o.mass*(1-age/lifetime)
   }
  }
  // Filter a small share of available debris into the bed. Stagger
  // patches so every patch gets one opportunity per 256 ticks.
  const phase=(p.t-bed.since)%256
  for(let i=phase;i<bed.sand.length;i+=256){
   const b=p.forest.beds[i-n]
   const loc=b?{x:b.x,y:b.y,z:kelp.crown(b)}:center(i)
   if(!reef.clear(loc,1))continue
   // Currents recirculate some grains from below into the kelp canopy.
   if(b&&p.currents){
    const below=index(loc),lift=Math.min(.36,bed.sand[below],Math.max(0,1-bed.sand[i]))
    bed.sand[below]-=lift;bed.sand[i]+=lift
   }
   if(bed.cache[i]>=meal)continue
   const j=sea.index(loc)
   if(p.sea.debris[j]<meal*1.25)continue
   p.sea.debris[j]-=meal
   bed.cache[i]=meal;bed.restored++
  }
 }
 function release(p){
  p.food.push(...p.silt.pending)
  delete p.silt.pending
 }
 return {enable,extend,patch,sense,sweep,tick,release,index,center,n,lifetime,fee,meal,names}
})()
if(typeof module!=='undefined')module.exports=Silt
