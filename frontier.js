'use strict'

// v99. A chart address is stable for the lifetime of the expedition.
// Array positions are temporary and are never used as an animal's memory key.
const Frontier=(()=>{
 const browser=typeof module==='undefined'
 const width=browser?TankWidth:require('./tank-width')
 const columns=32,rows=16,count=columns*rows,capacity=46
 const directions=['East','South','West','North']
 const xOf=id=>id%columns,yOf=id=>Math.floor(id/columns)
 const key=(x,y)=>((y+rows)%rows)*columns+(x+columns)%columns
 const adjacent=(id,d)=>key(xOf(id)+[1,0,-1,0][d],yOf(id)+[0,1,0,-1][d])
 const initial=[key(16,8),key(17,8),key(16,7),key(15,8),key(16,9)]
 const kinds=['Coral towers','Root forest','Stone shelves','Basalt trench','Seagrass banks','Open blue','Kelp maze','Hot springs']
 const names=['Sunlit','Moonrise','Copper','Violet','Jade','Pelican','Cobalt','Ember','Opal','Pearl','Indigo','Lime','Azure','Moss','Saffron','Cloud']
 const noun=['Reef','Sound','Shelf','Narrows','Banks','Reach','Grove','Vents']
 const coord=id=>String.fromCharCode(65+yOf(id))+(xOf(id)+1)
 function random(seed){
  let h=2166136261
  for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619)
  return ()=>{h=(Math.imul(1664525,h)+1013904223)>>>0;return h/4294967296}
 }
 function describe(seed,id){
  const draw=random(seed+'/region/'+id),index=initial.indexOf(id)
  const kind=index<0?Math.floor(draw()*kinds.length):[0,5,2,3,4][index]
  const sun=[.96,.56,.84,.47,.90,1,.62,.77][kind]*(.86+.14*draw())
  return {id,kind,i:[0,1,2,3,4,2,1,0][kind],sun,
   name:names[index<0?Math.floor(16*draw()):index]+' '+noun[kind]}
 }
 function geography(seed,id){
  const m=describe(seed,id),draw=random(seed+'/current/'+id)
  Object.assign(m,{x:width/2,y:360,z:60,nextId:100000+id,stride:count})
  if(m.kind===7||m.kind===4)m.springs=Array.from({length:m.kind===7?5:2},()=>({x:140+draw()*(width-280),y:120+480*draw()}))
  return m
 }
 function tide(m,t){
  m.flow=Math.sin(t*2*Math.PI/500)
  m.swell=Math.cos(t*.023)
 }
 function shape(p){
  const b=p.basin,d=random(p.seed+'/relief'),terrain=p.ledges.relief
  const L=browser?Ledges:require('./ledges')
  terrain.name=kinds[b.kind]
  // Keep the landing strip clear for crossings at every depth.
  p.ledges.ocean=true
  const safe=(x,y,a,r)=>Math.min(x,width-x)>a+12&&Math.min(y,720-y)>r+12
  terrain.forms=terrain.forms.filter(([x,y,z,a,r],i)=>(b.kind!==5||i%4===0)&&safe(x,y,a,r))
  for(const f of terrain.forms){
   const dx=(d()-.5)*60,dy=(d()-.5)*54
   if(safe(f[0]+dx,f[1]+dy,f[3],f[4])){
    f[0]=Math.max(f[3],Math.min(width-f[3],f[0]+dx))
    f[1]=Math.max(f[4],Math.min(720-f[4],f[1]+dy))
   }
   f[5]=Math.min(168,f[5]*(.82+.28*d()))
  }
  const n=b.kind===5?1:b.kind===3?10:5
  for(let i=0;i<n;i++){
   const x=100+d()*(width-200),y=100+520*d(),a=21+33*d(),r=20+40*d()
   if(safe(x,y,a,r)&&Math.abs(x-420)>165)terrain.forms.push([x,y,b.kind===6?0:180,a,r,64+82*d()])
  }
  if(b.kind===5){
   // Keep a pair of short stands on the margin and a single outcrop.
   terrain.forms=[[122,126,180,31,29,39]]
   terrain.description='Low rocks and two stands of short kelp at the western margin.'
   p.ledges.walls=[]
  }else L.erode(p.ledges)
  for(const c of p.cells)L.resolve(p.ledges,c,7)
  for(const f of p.food)L.resolve(p.ledges,f,3)
  for(const bed of p.forest.beds){
   bed.x=55+d()*(width-110);bed.y=60+600*d()
   bed.radius=(b.kind===6?99:b.kind===5?30:54)+18*d()
   bed.top=(b.kind===4?12:28)+d()*48
   bed.kind=Math.floor(3*d())
   if(b.kind===5){
    bed.x=64;bed.y=bed===p.forest.beds[0]?178:555
    bed.top=123;bed.radius=25
   }
  }
 }
 function make(seed,id,n=0){
  const m=geography(seed,id)
  if(n){m.nextId=1+id*128;m.stride=1}
  const P=browser?{pond,setPredation}:require('./pond')
  const p=P.pond(seed+'@'+id,true,'deep','column',true,true,m,n)
  P.setPredation(p,true)
  m.nextId=100000+id;m.stride=count
  const modules=browser?[Language,Integrated,Social,Sea,Body,Expectations,Places]:
   ['language','integrated','social','sea','body','expectations','places'].map(name=>require('./'+name))
  for(const mod of modules)mod.enable(p)
  const w={basins:[p],open:true,since:0}
  if(m.kind===5)p.forest.beds.length=2
  const layers=browser?[Undertow,Judgment,Digestion,Plumes,Relearning,Imagination,Silt,Foresight,Fanout,Tasting,Waters]:
   ['undertow','judgment','digestion','plumes','relearning','imagination','silt','foresight','fanout','tasting','waters'].map(name=>require('./'+name))
  for(const [i,mod] of layers.entries())mod.enable(w,i===4?'ordered':i===7?'replay':undefined)
  const L=browser?Ledges:require('./ledges'),K=browser?Kelp:require('./kelp')
  L.enable(w,'recall',true)
  shape(p)
  K.garden(p);if(m.kind!==5)K.shores(w)
  const O=browser?Orchards:require('./orchards')
  O.enable(w)
  p.navigation.outcomes=p.navigation.trail=true
  p.sea.since=p.plumes.since=id%8
  return p
 }
 function install(w,mode){
  if(mode==='unified')(browser?Ledges:require('./ledges')).enableBank(w)
  const A=browser?AssociationMemory:require('./experiments/live-sparse/memory')
  const H=browser?Hydro:require('./hydro')
  A.enable(w);(browser?Pleasure:require('./pleasure')).enable(w,'full')
  H.enable(w,true,true);H.optic.enable(w,'split')
  const web=browser?FoodWeb:require('./food-web')
  web.enable(w,{shoal:'learn'})
  const layers=browser?[Pain,Hunt,Pursuit,LivingReef,FreeMarks,Personal]:
   ['pain','hunter-learning','pursuit','living-reef','free-marks','personal'].map(name=>require('./'+name))
  for(const [i,mod] of layers.entries())mod.enable(w,i===2?'blend':undefined)
  if(mode&&mode!=='legacy')for(const p of w.basins)(browser?LifeHistory:require('./life-history')).enable(p,mode)
 }
 function start(seed='delta',mode='unified',school=mode==='unified'?'hunters':'coast'){
  const w={open:true,since:0,focus:0,reach:{since:0},events:[],traffic:[],travelers:0,hunters:0,returns:0,
   ocean:{seed,mode,visited:{},rest:{},paths:{},moves:0,generation:0},basins:initial.map((id,i)=>make(seed,id,i<3?22:21))}
  const N=browser?Nursery:require('./nursery'),life=browser?Longevity:require('./longevity')
  N.seed(w,school);life.begin(w);install(w,mode)
  for(const p of w.basins){
   const m=p.basin
   w.ocean.visited[m.id]={at:0,visits:1}
   tide(m,0)
  }
  allocate(w)
  return w
 }
 // Three pressure solves at most. Remaining occupied regions use the
 // analytic current model, sharing two regions' worth of tracer updates.
 // Allocation depends only on animals, never the viewer or device speed.
 function allocate(w){
  const order=w.basins.slice().sort((a,b)=>b.cells.length-a.cells.length||a.basin.id-b.basin.id)
  const stride=Math.max(1,Math.ceil((order.length-3)/2))
  const liquid=browser?Liquid:require('./liquid')
  for(const [i,p] of order.entries()){
   p.basin.cadence=i<3?1:stride
   p.basin.slot=i<3?0:(i-3)%stride
   if(i<3&&!p.liquid)liquid.initialize(p)
   if(i>=3)delete p.liquid
  }
 }
 function discover(w,id,t){
  const o=w.ocean
  if(o.rest[id]){
   const p=o.rest[id]
   delete o.rest[id]
   wake(p,t)
   return p
  }
  const p=make(o.seed,id)
  p.nursery={mode:'coast',spacing:true,ripe:600,need:180,gap:750,bodyCost:.32,elder:8000,lifespan:12000,capacity:9}
  install({basins:[p]},o.mode)
  if(o.patient)(browser?Patient:require('./patient')).initialize(p,o.patient,o.ambush)
  if(o.hunting)(browser?Intercept:require('./intercept')).initialize(p,o.hunting,o.rivals)
  // Local deadlines begin on discovery, while weather uses the shared day.
  for(const r of p.regions){r.at+=t;r.since=t}
  for(const f of p.food){
   f.expires+=t
   if(f.pod){f.pod.born+=t;f.pod.next+=t}
  }
  for(const bed of p.orchard.beds)bed.first+=t
  p.t=p.neuralStart=p.start.t=t
  p.weather=(browser?Changing:require('./changing')).conditions(p)
  o.visited[id]={at:t,visits:0}
  return p
 }
 function sleep(p){
  // Keep living stock, shells, sediment, terrain and its local random
  // streams. Short-lived chemical trails and wakes dissipate offshore.
  delete p.liquid;delete p.field;delete p.plumes.field
  p.origins={};p.language.waves=[];p.language.recent=[];p.language.history=[]
  p.history=[p.start];p.sea.history=[];p.captures=[]
  return p
 }
 function wake(p,t){
  const web=browser?FoodWeb:require('./food-web'),C=browser?Column:require('./column')
  const delta=t-p.t,b=p.sea
  p.t=t
  // Bounded catch-up rather than replaying an arbitrarily long absence.
  // Dormant silvers retain their own weights. Retire expired food into
  // debris and account for every unit of decay and photosynthesis.
  for(let j=p.food.length-1;j>=0;j--){
   const f=p.food[j]
   // The whole forage chain sleeps together. Expiring the last living
   // copepod while silvers sleep would permanently strand that school.
   if(f.pod){f.pod.born+=delta;f.pod.next+=delta;f.expires+=delta}
   else if(f.expires<=t){web.expire(p,f);p.food.splice(j,1)}
  }
  const decay=1-Math.exp(-delta/130),growth=(1-Math.exp(-delta/360))*p.basin.sun
  for(let i=0;i<b.algae.length;i++){
   const loss=b.debris[i]*decay
   const gain=Math.min(b.nutrients[i]+loss,Math.max(0,.13-b.algae[i])*growth*Math.exp(-Math.floor(i/(b.algae.length/6))*.45))
   b.debris[i]-=loss;b.algae[i]+=gain;b.nutrients[i]+=loss-gain
   p.web.sun+=gain*web.unit;p.web.heat+=loss*web.unit
  }
  p.field=Array(6*C.N).fill(0)
  const Pl=browser?Plumes:require('./plumes')
  delete p.plumes;Pl.enable({basins:[p]})
  p.plumes.since=p.sea.since
  p.weather=(browser?Changing:require('./changing')).conditions(p)
 }
 // Sight across occupied edges uses snapshots from before the stroke.
 // Only the owning region can consume a particle or capture an animal.
 function snapshot(w){
  const last=new Map(),active=new Map(w.basins.map(p=>[p.basin.id,p]))
  for(const p of w.basins){
   p.ledges.fringe={food:[],fish:[],prey:[],shells:[]}
   for(const c of p.cells)last.set(c.id,{id:p.basin.id,x:c.x,y:c.y})
  }
  for(const src of w.basins){
   const id=src.basin.id
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    if(!x&&!y)continue
    const dst=active.get(key(xOf(id)+x,yOf(id)+y))
    if(!dst)continue
    const edge=dst.ledges.fringe
    function project(objects,list){
     for(const o of objects){
      const u=o.x-x*width,v=o.y-y*720
      if(u< -200||u>width+200||v< -200||v>920)continue
      if(list===edge.shells){
       if(o.held==null)list.push({x:u,y:v,z:o.z,held:null,stone:o.stone,size:o.size,bed:o.bed})
      }else if(list===edge.food){
       const {z,kind,site,bud,sifted,hand,mineral,ground,orchard,look,scale,a,pitch,roll}=o
       list.push({x:u,y:v,z,kind,site,bud,sifted,hand,mineral,ground,orchard,look,scale,a,pitch,roll,pod:o.pod&&{mysid:o.pod.mysid,heading:o.pod.heading}})
      }else{
       const {z,id,parent,hunter,arms,canopy86,surfacing,digest,body}=o
       list.push({x:u,y:v,z,id,parent,hunter,a:o.a,age:o.age,family:o.family,morph100:{flash:o.morph100?.flash},patient:o.patient&&{glow:o.patient.glow,power:o.patient.power},silver:o.silver,arms,canopy86,surfacing,digest,
        body:body&&{pressure:body.pressure,distress:body.distress}})
      }
     }
    }
    project(src.food,edge.food)
    project(src.cells,edge.fish)
    project(src.web.shoal.fish,edge.prey)
    if(src.life100?.mode==='unified'&&src.nests)project(src.nests.objects,edge.shells)
   }
  }
  return last
 }
 function exchange(w,last){

  const active=new Map(w.basins.map(p=>[p.basin.id,p]))
  const o=w.ocean,t=w.basins[0].t,focus=w.basins[w.focus]
  let follow=focus
  const pass=browser?Passage:require('./passage'),zero={x:0,y:0}
  for(const src of w.basins.slice()){
   delete src.ledges.fringe
   const from=src.basin.id
   if(t%8===0){
    const east=active.get(adjacent(from,0)),south=active.get(adjacent(from,1))
    if(east)for(let y=30;y<720;y+=60)pass.mix(src,east,.5,{x:width-30,y},{x:30,y})
    if(south)for(let x=30;x<width;x+=60)pass.mix(src,south,.5,{x,y:690},{x,y:30})
   }
   // The motor already wraps local coordinates. Change the owner once,
   // after all strokes, preserving the distance travelled past the edge.
   for(let i=src.cells.length-1;i>=0;i--){
    const c=src.cells[i],before=last.get(c.id)??last.get(c.parent)
    if(!before||before.id!==from)continue
    const dx=Math.round((before.x-c.x)/width),dy=Math.round((before.y-c.y)/720)
    if(!dx&&!dy)continue
    const to=key(xOf(from)+dx,yOf(from)+dy)
    let dst=active.get(to)
    if(!dst){
     dst=discover(w,to,t);tide(dst.basin,t)
     active.set(to,dst);w.basins.push(dst)
    }
    // A held shell travels at the lip. Keep the other carriers' indices valid.
    const load=c.nest.load
    if(load!=null){
     const [shell]=src.nests.objects.splice(load,1)
     for(const other of src.cells)if(other.nest.load>load)other.nest.load--
     c.nest.load=dst.nests.objects.push(shell)-1
    }
    pass.migrate(src,dst,i,from,to,zero,zero,true)
    if(src===focus)follow=dst
    if(c.trips===1)w.travelers++
    if(c.homeBasin===to)w.returns++
    if(c.hunter)w.hunters++
    o.moves++;o.visited[to].visits++
    const path=from+'-'+to
    o.paths[path]=(o.paths[path]||0)+1
    w.events.unshift({t,id:c.id,from,to,hunter:!!c.hunter,family:c.family})
    if(w.events.length>32)w.events.pop()
   }
  }
  const occupied=w.basins.filter(p=>p.cells.length)
  if(!occupied.length)return
  for(const p of w.basins)if(!p.cells.length)o.rest[p.basin.id]=sleep(p)
  if(occupied.length!==w.basins.length||o.generation!==o.moves||t%200===0){
   w.basins=occupied
   w.focus=Math.max(0,occupied.indexOf(focus.cells.length?focus:follow))
   allocate(w);o.generation=o.moves
  }
 }
 function advance(w,observeStroke,observer){
  const last=snapshot(w)
  const pop=w.basins.reduce((n,p)=>n+p.cells.reduce((v,c)=>v+1+!!c.due,0),0)
  let room=Math.max(0,capacity-pop)
  for(const p of w.basins){
   tide(p.basin,p.t+1)
   p.broodRoom=room
   const stepper=browser?step:require('./pond').step
   stepper(p,observeStroke,p===w.basins[w.focus]?observer:undefined)
   room=p.broodRoom
  }
  exchange(w,last)
  if(w.lifetimes)(browser?Longevity:require('./longevity')).census(w)
 }
 return {start,advance,exchange,discover,allocate,describe,coord,adjacent,snapshot,tide,columns,rows,count,kinds,capacity,initial,directions}
})()
if(typeof module!=='undefined')module.exports=Frontier
