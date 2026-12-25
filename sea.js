'use strict'

// Concentrations in a 16 or 24 × 12 × 6 water column, in relative units.
// All rates are simulation parameters. One update spans eight pond ticks.
const Sea=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const kelp=typeof module==='undefined'?(typeof Kelp==='undefined'?null:Kelp):require('./kelp')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const X=lakeWidth/60,Y=12,Z=6,S=X*Y,N=S*Z,interval=8
 const clamp=(v,max=1)=>Math.max(0,Math.min(max,v))
 const cells=Array.from({length:N},(_,i)=>{
  const x=(i%X+.5)*60,y=(Math.floor(i/X)%Y+.5)*60,z=(Math.floor(i/S)+.5)*30
  const tile=reef.tiles[reef.index(x,y)]
  return {x,y,z,u:tile.u,v:tile.v,solid:z>120&&tile.solid}
 })
 cells.forEach((o,i)=>{
  const j=i%S
  o.edges=[i+(i%X?-1:X-1),i+(i%X===X-1?1-X:1),i+(j<X?S-X:-X),i+(j>=S-X?X-S:X),i-S,i+S]
   .map(k=>k<0||k>=N||cells[k].solid?i:k)
 })
 // A coarse reef cell can contain a sliver of open water. Use the
 // closest unobstructed layer above it for animals in those slivers.
 function index(o){
  let i=Math.floor(o.x/60)+X*Math.floor(o.y/60)+S*clamp(Math.floor(o.z/30),Z-1)
  while(cells[i].solid)i-=S
  return i
 }
 function draw(b){
  b.state=(Math.imul(b.state,1664525)+1013904223)>>>0
  return b.state/4294967296
 }
 function enable(p){
  if(!p.column||p.sea)return p
  const empty=()=>Array(N).fill(0)
  const b=p.sea={since:p.t,state:(p.state^0x54ab87dd)>>>0,algae:empty(),nutrients:empty(),
   debris:empty(),oxygen:empty(),transmission:empty(),demand:empty(),harvest:0,respiration:0,history:[]}
  b.phase=draw(b)*Math.PI*2
  cells.forEach(({x,y,z,solid},i)=>{
   if(solid)return
   const patch=(.5+.5*Math.cos(x*Math.PI/240+b.phase)*Math.sin(y*Math.PI/180))**3
   b.algae[i]=(.07+.86*patch)*Math.exp(-z/60)
   b.nutrients[i]=.24+.5*patch+.28*z/180
   b.debris[i]=.02+.2*patch
   b.oxygen[i]=clamp(1-z/155+.04)
  })
  shade(b);record(p)
  return p
 }
 function shade(b){
  for(let i=0;i<N;i++){
   const above=i<S?1:b.transmission[i-S]
   b.transmission[i]=above*Math.exp(-.55*b.algae[i]-.18*b.debris[i])
  }
 }
 function record(p){
  const b=p.sea
  let algae=0,oxygen=0,low=0,n=0
  for(let i=0;i<N;i++)if(!cells[i].solid){
   n++;algae+=b.algae[i];oxygen+=b.oxygen[i];low+=+(b.oxygen[i]<.35)
  }
  b.history.push({t:p.t,algae:algae/n,oxygen:oxygen/n,low:low/n})
  if(b.history.length>121)b.history.shift()
 }
 function tick(p){
  const b=p.sea
  if((p.t-b.since)%interval)return
  if(p.web){
   (typeof module==='undefined'?FoodWeb:require('./food-web')).cycle(p)
   shade(b)
   if((p.t-b.since)%48===0)record(p)
   return
  }
  const {algae:A,nutrients:F,debris:D,oxygen:O}=b
  const algae=A.slice(),nutrients=F.slice(),debris=D.slice(),oxygen=O.slice()
  const phase=b.phase+p.t*Math.PI/1300
  for(let i=0;i<N;i++){
   const {solid,edges,x,y,z}=cells[i]
   if(solid)continue
   const [l,r,t,h,up,down]=edges
   const stream=p.liquid?reef.fluid(p,cells[i]):p.anticipation?reef.stream(p,z):null
   const u=p.liquid?stream.x:cells[i].u+(stream?.x||0),v=p.liquid?stream.y:cells[i].v+(stream?.y||0)
   const w=p.liquid?2*stream.z:0
   let flow=p.currents?interval/60:0
   if(p.liquid)flow=Math.min(flow,.68/(Math.abs(u)+Math.abs(v)+Math.abs(w)||1))
   function mix(a){
    const q=a[i]
    return q+.011*(a[l]+a[r]+a[t]+a[h]-4*q)+.012*(a[up]+a[down]-2*q)+
     flow*(Math.abs(u)*(a[u>0?l:r]-q)+Math.abs(v)*(a[v>0?t:h]-q)+Math.abs(w)*(a[w>0?up:down]-q))
   }
   const plankton=mix(A),food=mix(F),waste=mix(D)
   const light=p.weather.light*Math.exp(-z/75)*b.transmission[i]
   const growth=Math.min(food,.42*light*food/(.18+food)*plankton*(1-plankton))
   const death=plankton*(.028+.022*(1-light))
   const decay=.085*waste
   // Sinking moves detritus to the layer below, stopping at rock or bed.
   const sinking=.16*((up===i?0:D[up])-(down===i?0:D[i]))
   let upwelling=(.5+.5*Math.cos(x*Math.PI/240+phase)*Math.sin(y*Math.PI/180-phase*.5))**5
   if(p.basin?.springs&&z>45)for(const s of p.basin.springs){
    upwelling+=.93*Math.max(0,1-((x-s.x)**2+(y-s.y)**2)/100**2)
   }
   algae[i]=clamp(plankton+growth-death)
   debris[i]=clamp(waste+death-decay+sinking,3)
   nutrients[i]=clamp(food-growth+decay+.095*upwelling-.012*food,2)
   // Surface exchange and slow background renewal oppose respiration.
   const base=clamp(1-z/155)
   oxygen[i]=clamp(mix(O)+(base-O[i])*(i<S?.28:.045)+.72*growth-1.27*decay-.017*plankton-b.demand[i])
   b.demand[i]=0
  }
  Object.assign(b,{algae,nutrients,debris,oxygen})
  if(p.forest)kelp.cycle(p,{index,cells})
  shade(b)
  if((p.t-b.since)%48===0)record(p)
 }
 // Bias free plankton food towards dense patches without increasing the
 // food budget or consuming random numbers from any of the existing streams.
 function place(p,f){
  if(!f||f.kind!==0||f.mineral||f.site!=null)return
  const b=p.sea
  let best=-1,chosen
  for(let k=0;k<5;k++){
   const i=Math.floor(draw(b)*S*3)
   const score=b.algae[i]*draw(b)
   if(score>best){best=score;chosen=i}
  }
  const o=cells[chosen]
  if(b.algae[chosen]<.045)return
  f.x=o.x+54*(draw(b)-.5);f.y=o.y+54*(draw(b)-.5);f.z=o.z+24*(draw(b)-.5)
  b.algae[chosen]-=.025;b.harvest++
 }
 // Eight samples along the actual flash path, including toroidal seams.
 function clarity(p,c,dx,dy,dz,d){
  let opacity=0
  for(let j=0;j<8;j++){
   const k=(j+.5)/8
   const i=index({x:(c.x+dx*k+lakeWidth)%lakeWidth,y:(c.y+dy*k+720)%720,z:c.z+dz*k})
   opacity+=p.sea.algae[i]+.5*p.sea.debris[i]+(p.sea.silt?.[i]||0)
  }
  return Math.exp(-opacity*d/400)
 }
 return {cells,index,enable,tick,place,clarity,X,Y,Z,S,N,interval}
})()
if(typeof module!=='undefined')module.exports=Sea
