'use strict'

// Organic energy is measured in swimmer energy units. Dissolved mineral
// nutrients can be reused, but carry no usable energy until photosynthesis.
const FoodWeb=(()=>{
 const S=typeof module==='undefined'?Sea:require('./sea')
 const H=typeof module==='undefined'?Habitat:require('./habitat')
 const D=typeof module==='undefined'?Digestion:require('./digestion')
 const K=typeof module==='undefined'?Kelp:require('./kelp')
 const school=typeof module==='undefined'?Shoal:require('./shoal')
 const unit=1800,meal=.025,bud=.018,tissue=6,kelpSize=3
 const sum=xs=>xs.reduce((a,b)=>a+b,0)
 const price=f=>f.pod?.energy??(f.bud==null?meal:bud)*unit
 function animal(c){
  let total=tissue+Math.max(0,c.e)+(c.due?55+tissue:0)
  for(const q of c.gut.packets)total+=q.organic*(1-q.steps/D.absorption)
  return total
 }
 function inventory(p){
  const b=p.sea
  let fish=0,food=0,plants=0
  for(const c of p.cells)fish+=animal(c)
  if(p.web?.shoal)for(const c of p.web.shoal.fish)fish+=c.e
  for(const f of p.food)food+=price(f)
  if(p.grounds)for(const bed of p.grounds.beds)if(bed.reserve)food+=price(bed.reserve)
  for(const bed of p.orchard.beds)plants+=bed.reserve
  for(const bed of p.forest.beds)plants+=bed.mass*kelpSize+bed.reserve
  return {algae:unit*sum(b.algae),plants:unit*plants,food,fish,
   debris:unit*sum(b.debris),buried:unit*sum(p.silt.cache)}
 }
 function audit(p){
  const {opening,sun,heat,imports,exports}=p.web
  const pools=inventory(p),stock=sum(Object.values(pools))
  const expected=opening+sun+imports-exports-heat
  return {pools,stock,expected,error:stock-expected}
 }
 function transfer(a,b,n){
  if(n<0)return transfer(b,a,-n)
  a.web.exports+=n;b.web.imports+=n
 }
 function pay(p,o,n){
  const i=S.index(o),a=p.sea.algae
  if(a[i]<n/unit)return false
  a[i]-=n/unit
  return true
 }
 function debris(p,o,n,source){
  if(!n)return
  p.sea.debris[S.index(o)]+=n/unit
  p.web[source]+=n
 }
 function respire(p,o,n){
  p.sea.nutrients[S.index(o)]+=n/unit
  p.web.heat+=n
 }
 function expire(p,f){
  if(f.pod)(f.pod.mysid?p.web.mysids:p.web.pods).deaths++
  debris(p,f,price(f),'expired')
 }
 function portion(prey,larger=false){
  if(larger)return Math.min(85,.80*animal(prey))
  return Math.min(58,17+prey.e*.63,.94*animal(prey))
 }
 function carcass(p,c,taken=0){
  debris(p,c,animal(c)-taken,'carcasses')
  p.web.deaths++
 }
 // A packet carries both gross energy and a signed physiological effect.
 // Unusable material emerges at the swimmer's position during absorption.
 function digest(p,c,q){
  const usable=Math.max(0,q.value)
  debris(p,c,(q.organic-usable)/D.absorption,'waste')
  if(q.value<0)c.toxin-=q.value/D.absorption
 }
 function spend(p,c,before){
  // No unbacked energy debt on the last stroke. Costs include damage
  // from toxins absorbed this tick, and exclude food paid by anemones.
  const cost=before+c.intakeWeb-c.e+c.toxin+Math.min(0,c.e)
  if(cost< -1e-8)throw Error('Unfunded swimmer gain')
  const used=Math.max(0,cost)
  debris(p,c,used*.08,'waste')
  respire(p,c,used*.92)
  c.intakeWeb=c.toxin=0
 }
 function enable(w,{shoal=false,pods=shoal,nursery=pods,flexible=!nursery,larger=false}={}){
  if(shoal&&!pods)throw Error('Silvers need copepods')
  if(pods&&!nursery)throw Error('Copepods use the juvenile diet')
  if(nursery&&(flexible||larger))throw Error('Juvenile diet uses the regular prey-only adult diet')
  if(w.basins.some(p=>p.t||p.web||!p.orchard||!p.silt||!p.digestion))throw Error('Start the food web in a fresh Combined sea')
  for(const p of w.basins){
   // The opening plankton must be affordable too, including vent particles.
   p.food=p.food.filter(f=>pay(p,f,price(f)))
   const phase=S.cells.map((_,i)=>((Math.imul(i,2654435761)^p.sea.state)>>>0)/4294967296)
   p.web={opening:sum(Object.values(inventory(p))),sun:0,heat:0,imports:0,exports:0,
    expired:0,carcasses:0,waste:0,deaths:0,spawned:0,phase,serial:0,
    flexible,larger,incidental:0,initial:p.cells.length}
   if(nursery)Object.assign(p.web,{nursery:true,plankton:0})
   if(pods)seedPods(p)
   if(shoal)school.seed(p,{price},shoal)
  }
  return w
 }
 // Turn part of the paid starting plankton into drifting micrograzers.
 // No replacements appear after extinction. Even a newborn occupies a
 // regular food slot, carries real tissue and has to graze to reproduce.
 function seedPods(p){
  const s=p.web.pods={founders:0,births:0,deaths:0,grazer:0,hunter:0,grazed:0,peakGen:0}
  for(const f of p.food){
   if(s.founders>=16)break
   if(f.kind!==0||f.site!=null||f.bud!=null||f.mineral||f.hand||f.sifted!=null)continue
   const n=++s.founders
   f.pod={energy:price(f),gen:0,born:0,next:96,heading:n*2.4,phase:n%23}
   f.expires=400+8*n
  }
 }
 // Mysids replace paid, loose particles. Keep their mass and location.
 function seedMysids(p){
  const s=p.web.mysids={peakGen:0,founders:0,births:0,deaths:0,hunter:0,grazer:0,grazed:0}
  for(const f of p.food){
   if(s.founders>=(p.life100.mode!=='mysids'?32:12))break
   if(f.pod||f.bud!=null||f.site!=null||f.mineral||f.sifted!=null||f.hand||f.bed86!=null)continue
   const n=++s.founders
   f.pod={mysid:true,energy:price(f),gen:0,born:p.t,next:p.t+128,heading:n*2.4,phase:n%23}
   f.kind=0;f.expires=p.t+760+8*n
  }
 }
 function kick(p,f){
  const a=f.pod
  const t=(p.t+a.phase)%23
  if(a.mysid){
   // Short excursions from the nearest kelp fringe. In exposed water
   // they drift and swim between depth bands instead.
   if(!t){
    let nearest=200,bed
    for(const b of p.forest.beds){
     const d=Math.hypot(b.x-f.x,b.y-f.y)
     if(d<nearest){bed=b;nearest=d}
    }
    a.heading=bed?Math.atan2(bed.y-f.y,bed.x-f.x)+(nearest<bed.radius?2.1:.5):
     a.heading+1.35*Math.sin(.057*p.t+a.phase)
   }
   const step=t<4?1.8:.33
   H.drift({currents:false},f,3,step*Math.cos(a.heading),step*Math.sin(a.heading))
   const z=f.z+.09+.38*Math.tanh((88+43*Math.sin(p.t*.017+a.phase)-f.z)/22)
   if(z>3&&z<177&&H.clear({x:f.x,y:f.y,z},3))f.z=z
   return
  }
  if(!t)a.heading=(a.heading+1.7+.7*Math.sin(p.t*.13+a.phase))%(2*Math.PI)
  if(t<5){
   const step=1.25*(1-t/5)
   H.drift({currents:false},f,3,step*Math.cos(a.heading),step*Math.sin(a.heading))
  }
 }
 function graze(p){
  const algae=p.sea.algae
  let shrimp=0
  let room=280-(p.grounds?.pending||0)
  for(const f of p.food)if(f.bud==null){room--;if(f.pod?.mysid)shrimp++}
  for(let j=p.food.length-1;j>=0;j--){
   const f=p.food[j],a=f.pod
   if(!a)continue
   const s=a.mysid?p.web.mysids:p.web.pods
   const pool=a.mysid?p.sea.debris:algae
   const i=S.index(f),bite=Math.min(pool[i]*unit,3*pool[i]/(.08+pool[i]),(72-a.energy)/.8)
   pool[i]-=bite/unit;s.grazed+=bite
   a.energy+=.8*bite
   debris(p,f,.2*bite,'waste')
   const burn=Math.min(a.mysid ? .59:.46,a.energy)
   respire(p,f,burn);a.energy-=burn
   if(a.energy<=0){
    s.deaths++;p.food.splice(j,1);room++;continue
   }
   if(room<=0||a.energy<60||p.t<a.next||a.mysid&&shrimp>=(p.life100.mode!=='mysids'?72:32))continue
   a.energy-=26;a.next=p.t+(a.mysid?128:96)
   respire(p,f,2)
   const pod={energy:24,gen:a.gen+1,born:p.t,next:p.t+96,heading:a.heading+Math.PI,phase:(a.phase+11)%23}
   if(a.mysid){pod.mysid=true;pod.next=p.t+128;shrimp++}
   p.food.push({x:f.x,y:f.y,z:f.z,kind:0,payload:f.payload,film:f.film,expires:p.t+(a.mysid?800:480),pod})
   s.births++;s.peakGen=Math.max(s.peakGen,pod.gen);room--
  }
 }
 // Conservative transport. Move each flux out of the donor and into the
 // recipient, including at seams, blocked faces and the sea floor.
 function transport(p,a,sink,rise,diff){
  const out=a.slice()
  for(let i=0;i<S.N;i++){
   const cell=S.cells[i],q=a[i]
   if(cell.solid||!q)continue
   const [l,r,t,h,up,down]=cell.edges
   const current=p.liquid?H.fluid(p,cell):H.stream(p,cell.z)
   let u=p.currents?((p.liquid?0:cell.u)+current.x)*S.interval/60:0
   let v=p.currents?((p.liquid?0:cell.v)+current.y)*S.interval/60:0
   let w=0
   if(p.liquid){
    w=current.z*S.interval/30
    const rate=Math.min(1,.68/(Math.abs(u)+Math.abs(v)+Math.abs(w)||1))
    u*=rate;v*=rate;w*=rate
    out[i]-=q*Math.abs(w);out[w<0?up:down]+=q*Math.abs(w)
   }
   const x=.012*q,y=diff*q
   out[i]-=4*x+2*y+q*(sink+rise+Math.abs(u)+Math.abs(v))
   out[l]+=x;out[r]+=x;out[t]+=x;out[h]+=x
   out[up]+=y+rise*q;out[down]+=y+sink*q
   out[u<0?l:r]+=Math.abs(u)*q;out[v<0?t:h]+=Math.abs(v)*q
  }
  return out
 }
 function cycle(p){
  const b=p.sea,w=p.web
  const A=b.algae=transport(p,b.algae,.014,0,.035)
  const F=b.nutrients=transport(p,b.nutrients,0,.055,.035)
  const B=b.debris=transport(p,b.debris,.12,0,.018)
  const O=b.oxygen=transport(p,b.oxygen,0,0,.02)
  let growth=0,loss=0
  for(let i=0;i<S.N;i++){
   const {solid,z}=S.cells[i]
   if(solid)continue
   const light=p.weather.light*Math.exp(-z/105)*b.transmission[i]
   const a=A[i],nutrient=F[i]
   const g=Math.min(nutrient,.32*light*nutrient/(.18+nutrient)*a*Math.max(0,1-a))
   const shed=a*(.018+.018*(1-light)),decay=B[i]*.085
   A[i]+=g-shed;F[i]+=decay-g;B[i]+=shed-decay
   growth+=g;loss+=decay
   const base=Math.max(0,1-z/155)
   O[i]=Math.max(0,Math.min(1,O[i]+(base-O[i])*(i<S.S?.28:.045)+.72*g-1.27*decay-.017*a-b.demand[i]))
   b.demand[i]=0
  }
  w.sun+=unit*growth;w.heat+=unit*loss
  K.cycle(p,{index:S.index,cells:S.cells})
  if(w.pods)graze(p)
 }
 // Replace the global random draw with local budding. Each voxel has
 // its own phase. High biomass reaches a release sooner. Blocked buds
 // stay in the algae and cannot bank a burst of future food.
 function bloom(p,factor,prepare){
  const w=p.web,b=p.sea
  let room=280-(p.grounds?.pending||0)
  for(const f of p.food)if(f.bud==null)room--
  // A full basin may have only one vacancy. Rotate the first chance
  // through all 144 cells in this tick's group, rather than always
  // filling from the surface down. Both strides are coprime with 144.
  const slots=S.N/S.interval,start=Math.floor(p.t/S.interval)*53
  for(let j=0;j<slots;j++){
   const i=p.t%S.interval+((start+j*37)%slots)*S.interval
   const a=b.algae[i]
   if(a<meal)continue
   w.phase[i]=Math.min(1,w.phase[i]+.052*Math.sqrt(a)*factor*p.supply/100)
   if(w.phase[i]<1||room<=0||!p.supply)continue
   const o=S.cells[i],serial=++w.serial
   const f={x:o.x+50*((serial*.618033989)%1-.5),y:o.y+50*((serial*.414213562)%1-.5),
    z:o.z+22*((serial*.732050808)%1-.5),kind:(i+serial)%3,expires:p.t+245}
   if(!H.clear(f,3))continue
   if(p.ledges)H.ledges.resolve(p.ledges,f,3)
   if(S.index(f)!==i||!pay(p,f,price(f)))continue
   w.phase[i]=0;w.spawned++;b.harvest++;room--
   p.food.push(f);prepare(p,f)
  }
 }
 function hand(p,f){
  if(p.food.length>=300||!pay(p,f,price(f)))return false
  p.food.push(f);return true
 }
 return {unit,tissue,kelpSize,school,enable,seedMysids,pay,price,animal,inventory,audit,transfer,expire,carcass,portion,
  respire,debris,digest,spend,cycle,bloom,hand,kick,graze}
})()
if(typeof module!=='undefined')module.exports=FoodWeb
