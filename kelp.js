'use strict'

// Kelp is part of the physical world. Shapes repeat, so a glimpse of a
// particular canopy cannot reveal a unique site or a global position.
const Kelp=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const reef=typeof module==='undefined'?Habitat:require('./habitat')
 const kinds=['Ribbon','Fan','Pearl']
 const colors=[[.55,.82,.31],[.94,.65,.23],[.25,.85,.74]]
 const beds=[[226,208,71,0],[454,167,34,1],[730,208,48,2],
  [226,538,97,1],[519,539,57,2],[743,515,48,0],
  [63,368,81,2],[899,423,67,1],[637,330,58,0]]
 const wrap=(v,w)=>v>w/2?v-w:v< -w/2?v+w:v
 function enable(p){
  if(!p.physiology||p.forest)return p
  p.forest={since:p.t,beds:beds.map(([x,y,top,kind],i)=>({x,y,top,kind,
   radius:54+7*(i%3),mass:.77+.12*Math.sin(i*3+1)}))}
  return p
 }
 // Transplant living stands, retaining their biomass and bud reserves.
 // A bank stores its ellipsoid so rendering and concealment end at the
 // same bottom. In the hanging-root basin the shoots grow up from sand.
 function shores(w){
  for(const p of w.basins){
   const terrain=p.ledges?.relief
   if(!terrain||!p.forest||p.shore95||p.t)continue
   const root=p.basin.i===1
   const banks=root?[[121,200,180,80,80,0],[299,512,180,80,80,0]]:
    terrain.forms.filter(([x,y,z,a,b,h])=>z===180&&h>=110&&h<=151&&a>=30&&b>=30)
   const sites=[],beds=p.forest.beds
   const order=beds.map((b,i)=>i).sort((i,j)=>beds[j].mass-beds[i].mass)
   for(const [x,y,z,a,b,h] of banks){
    if(sites.length>=4)break
    const i=order[sites.length],bed=beds[i]
    if(!bed||reef.ledges.resolve(p.ledges,{x,y,z:24},7))continue
    const radius=Math.min(bed.radius,.96*Math.min(a,b))
    Object.assign(bed,{x,y,top:8,radius,bank:{a,b,h}})
    sites.push(i)
   }
   if(sites.length)p.shore95={sites,fryTicks:0,covered:0,meals:0,caught:0}
  }
  return w
 }
 function bottom(b,x=0,y=0){
  const r=b.bank
  return r?180-r.h*Math.sqrt(Math.max(0,1-(x/r.a)**2-(y/r.b)**2)):180
 }
 function crown(b){
  const base=b.bank?180-b.bank.h:180
  return base-(base-b.top)*(.55+.45*b.mass)
 }
 function shade(b,o){
  const dx=wrap(b.x-o.x,lakeWidth),dy=wrap(b.y-o.y,720)
  const r=1-(dx*dx+dy*dy)/(b.radius*b.radius)
  if(r<=0||o.z>bottom(b,dx,dy))return 0
  return r*b.mass*Math.max(0,Math.min(1,(o.z-crown(b)+8)/22))
 }
 function density(p,o){
  if(!p.forest||o.z<30&&!p.shore95)return 0
  let cover=0
  for(const b of p.forest.beds)if(o.z>=30||b.bank)cover=Math.max(cover,shade(b,o))
  return cover
 }
 // Observation only. Counters never feed back into steering or capture.
 function atShore(p,c){
  return p.shore95.sites.some(i=>shade(p.forest.beds[i],c)>=.12)
 }
 // Each attached bud costs part of the bed's nutrient uptake. Old buds
 // fall back into the local detritus pool on the next exchange.
 const budCost=.018
 function garden(p){
  if(!p.forest||p.forest.garden)return
  p.forest.garden={grown:0,eaten:0,shed:0}
  for(const b of p.forest.beds){b.reserve=0;b.serial=0}
 }
 function fruit(p,b,i,gain){
  const stats=p.forest.garden
  let count=0
  for(const f of p.food)if(f.bud===i)count++
  if(count>=4)return 0
  const cost=Math.min(gain*.25,budCost-b.reserve)
  b.reserve+=cost
  if(b.reserve>=budCost){
   const a=2.39996*++b.serial+i,r=b.radius*(.22+.1*(b.serial%5))
   const f={x:b.x+r*Math.cos(a),y:b.y+r*Math.sin(a),z:crown(b)+6,
    kind:5,bud:i,expires:p.t+416}
   if(f.z>=120&&!reef.clear(f,4))f.z=119
   if(p.ledges?.relief)reef.ledges.resolve(p.ledges,f,3)
   p.food.push(f)
   b.reserve=0;stats.grown++
  }
  return cost
 }
 // Coarse exchange on the same eight-tick clock as plankton. Fixed beds
 // use nutrients and light, respire at night and shed detritus.
 function cycle(p,sea){
  const water=p.sea
  if(p.forest.garden)for(let k=p.food.length-1;k>=0;k--){
   const f=p.food[k]
   if(f.bud==null||f.expires>p.t)continue
   const j=sea.index(f)
   if(p.web)(typeof module==='undefined'?FoodWeb:require('./food-web')).expire(p,f)
   else water.debris[j]=Math.min(3,water.debris[j]+budCost)
   p.food.splice(k,1);p.forest.garden.shed++
  }
  for(const [i,b] of p.forest.beds.entries()){
   const top=crown(b)
   const web=p.web&&(typeof module==='undefined'?FoodWeb:require('./food-web'))
   let gain=0,loss=0,n=0
   for(let z=15;z<bottom(b);z+=30){
    if(z<top-12)continue
    const i=sea.index({x:b.x,y:b.y,z})
    if(sea.cells[i].z<z)continue
    const light=p.weather.light*Math.exp(-z/105)*water.transmission[i]
    const uptake=Math.min(web?Math.max(0,(1-b.mass)*web.kelpSize-gain):Infinity,water.nutrients[i],.045*light*b.mass*(1-.6*b.mass))
    const respiration=.003*b.mass
    const shed=.002*b.mass
    water.nutrients[i]-=uptake
    if(web){
     water.debris[i]+=shed
     water.nutrients[i]+=.32*respiration
     p.web.heat+=.32*respiration*web.unit
     p.web.sun+=uptake*web.unit
    }else water.debris[i]=Math.min(3,water.debris[i]+shed)
    water.oxygen[i]=Math.max(0,Math.min(1,water.oxygen[i]+2.8*uptake-respiration))
    gain+=uptake;loss+=shed+.32*respiration;n++
   }
   if(p.forest.garden)gain-=fruit(p,b,i,gain)
   if(web)b.mass+=(gain-loss)/web.kelpSize
   else if(n)b.mass=Math.max(.28,Math.min(1,b.mass+(gain-loss)/n))
  }
 }
 // The retina sees coarse relative offsets to the shape of a canopy.
 // The base can be hidden behind a reef. Dim and cloudy water limit range.
 function glimpse(p,c,range){
  const view=[]
  const cos=Math.cos(c.a),sin=Math.sin(c.a)
  for(const b of p.forest.beds){
   const dx=wrap(b.x-c.x,lakeWidth),dy=wrap(b.y-c.y,720),d=dx*dx+dy*dy
   const dz=Math.max(0,crown(b)-c.z)
   if(d+dz*dz>(range+48*b.mass)**2||reef.blocked(c,dx,dy,d,dz,p.ledges))continue
   const step=4+4*Math.floor(Math.sqrt(d)/65)
   view.push({kind:b.kind,front:step*Math.round((dx*cos+dy*sin)/step),
    side:step*Math.round((dy*cos-dx*sin)/step)})
  }
  return view.sort((a,b)=>a.front*a.front+a.side*a.side-b.front*b.front-b.side*b.side)
 }
 return {kinds,colors,enable,garden,shores,atShore,bottom,crown,density,cycle,glimpse}
})()
if(typeof module!=='undefined')module.exports=Kelp
