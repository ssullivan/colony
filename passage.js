'use strict'

// Basin clocks advance together. Exchange starts once every population
// has completed its tick.
const Passage=(()=>{
 const lakeWidth=typeof module==='undefined'?TankWidth:require('./tank-width')
 const P=typeof module==='undefined'?{pond,step,setPredation}:require('./pond')
 const sea=typeof module==='undefined'?Sea:require('./sea')
 const lang=typeof module==='undefined'?Language:require('./language')
 const integrated=typeof module==='undefined'?Integrated:require('./integrated')
 const social=typeof module==='undefined'?Social:require('./social')
 const body=typeof module==='undefined'?Body:require('./body')
 const outcomes=typeof module==='undefined'?Expectations:require('./expectations')
 const places=typeof module==='undefined'?Places:require('./places')
 const period=500,radius=54,halfDepth=36
 function mouth(i,nextId){
  return {i,nextId,name:i?'Shaded Sound':'Sunlit Reef',sun:i ? .68:1,
   x:i?150:lakeWidth-150,y:330,z:60,flow:0}
 }
 function tide(w){
  const [a,b,reach]=w.basins
  const flow=w.open?Math.sin((a.t-w.since)*2*Math.PI/period):0
  a.basin.flow=flow;b.basin.flow=-flow
  if(a.anticipation)a.basin.swell=b.basin.swell=w.open?Math.sin((a.t-w.since)*2*Math.PI/320):0
  if(reach){
   const east=w.open?Math.cos((a.t-w.reach.since)*2*Math.PI/380):0
   b.basin.branch.flow=east
   reach.basin.flow=-east
   reach.basin.swell=w.open?Math.sin((a.t-w.reach.since)*2*Math.PI/260):0
  }
  for(let i=3;i<w.basins.length;i++){
   const m=w.basins[i].basin,left=w.basins[i-1].basin.branch
   const phase=(a.t-w.reach.since)*2*Math.PI/m.period
   left.flow=w.open?Math.sin(phase+m.offset):0
   m.flow=-left.flow
   m.swell=w.open?Math.cos(phase*1.5):0
  }
  return flow
 }
 function sibling(a,seed,gate,founders){
  const b=P.pond(seed,true,a.architecture,'column',a.variants,a.adapt,gate,founders)
  if(a.hunts!=null){
   P.setPredation(b,true)
   if(!a.predation)P.setPredation(b,false)
  }
  // Join at the current time, before starting any of the new animals' timers.
  b.t=b.neuralStart=b.start.t=a.t
  b.weather=(typeof module==='undefined'?Changing:require('./changing')).conditions(b)
  for(const r of b.regions){r.at+=a.t;r.since+=a.t}
  for(const f of b.food)f.expires+=a.t
  if(b.race)b.race.since=b.t
  lang.enable(b);integrated.enable(b,a.integrated.mode);social.enable(b,a.social.mode)
  sea.enable(b);body.enable(b);outcomes.enable(b,a.outcomes.policy);places.enable(b,a.navigation.mode)
  return b
 }
 function connect(a,open=true,founders=54){
  if(a.basin||!a.navigation)throw Error('Connect a single reef with place memory')
  // Reserve alternating future IDs even when upgrading an old, populous reef.
  a.basin=mouth(0,a.births+1)
  const b=sibling(a,a.seed+'-sound',mouth(1,a.births+2),founders)
  // Broad, deeper canopies and less incident light in the sound.
  for(const bed of b.forest.beds){
   bed.radius*=1.25;bed.top+=15;bed.kind=(bed.kind+1)%3
  }
  return {basins:[a,b],since:a.t,focus:0,open,events:[],traffic:[0,0],returns:0,travelers:0,hunters:0}
 }
 // The new inlet starts empty when an established world expands. Existing
 // residents can discover it as soon as the eastward tide is strong enough.
 function expand(w,founders=0){
  if(w.reach)return w
  const [a,b]=w.basins
  const next=Math.max(a.basin.nextId,b.basin.nextId)
  const gate={...mouth(2,next),name:'Amber Reach',sun:1,radius:75}
  const reach=sibling(a,a.seed+'-reach',gate,founders)
  b.basin.branch={x:lakeWidth-150,y:330,z:60,flow:0,radius:75}
  w.reach={since:a.t}
  w.basins.push(reach)
  w.traffic.push(0,0)
  for(const event of w.events)event.to=1-event.from
  // Reserve three disjoint sequences beyond all IDs used so far.
  const start=gate.nextId
  for(const side of w.basins){
   side.basin.nextId=start+side.basin.i
   side.basin.stride=3
  }
  // A crescent of shallow fan kelp, a broad central swim lane and two
  // springs. Only the water and rendering use the spring locations.
  const beds=[[205,176],[300,119],[405,84],[540,87],[661,153],[752,236],[770,470],[670,560],[559,610]]
  reach.forest.beds.forEach((bed,i)=>{
   const [x,y]=beds[i]
   Object.assign(bed,{x,y,kind:i%4===0?2:1,top:24+6*(i%3),radius:75+8*(i%3)})
  })
  gate.springs=[{x:316,y:445},{x:690,y:312}]
  tide(w)
  return w
 }
 // Called before installing the shared biology on a fresh five-basin sea.
 function extend(w){
  const a=w.basins[0]
  if(a.t||!w.reach||w.basins.length!==3||a.nursery)throw Error('Extend at sea creation')
  for(const i of [3,4]){
   const deep=i===3,next=Math.max(...w.basins.map(b=>b.basin.nextId))
   const gate={...mouth(i,next),radius:75,name:deep?'Violet Narrows':'Jade Banks',
    sun:deep ? .46:.94,period:deep?600:320,offset:deep?Math.PI/4:-Math.PI/2}
   const p=sibling(a,a.seed+(deep?'-narrows':'-banks'),gate,21)
   w.basins[i-1].basin.branch={x:lakeWidth-150,y:330,z:60,flow:0,radius:75}
   w.basins.push(p)
   w.traffic.push(0,0)
   // A winding lane between two dense walls, then low open banks
   // around a central upwelling. Canopies affect both drag and sight.
   p.forest.beds.forEach((bed,j)=>{
    const x=100+190*(j%5),y=105+490*Math.floor(j/5)
    Object.assign(bed,deep?
     {x:x+(j<5?0:85),y:y+(j<5?88:-88)+55*Math.sin(j*1.7),kind:2,top:50+j%3*9,radius:105}:
     {x,y,kind:j%2,top:18+6*(j%4),radius:58+j%3*8})
   })
   if(!deep)gate.springs=[{x:480,y:350}]
  }
  if(lakeWidth>960)for(const {forest,basin} of w.basins){
   for(let i=0;i<4;i++)forest.beds.push({
    x:1020+220*(i%2)+basin.i*18,y:195+335*Math.floor(i/2)+42*Math.sin(i+basin.i),
    top:29+9*((i+basin.i)%6),radius:57+5*basin.i,kind:(i+basin.i)%3,mass:.8})
  }
  const first=Math.max(...w.basins.map(b=>b.basin.nextId))
  for(const {basin} of w.basins){
   basin.stride=w.basins.length
   basin.nextId=first+basin.i
  }
  tide(w)
  return w
 }
 // Equal volumes exchanged in each direction. Mixing is conservative for
 // each tracer even on the ebb. Respiration stays with the water it used.
 function mix(a,b,flow,left=a.basin,right=b.basin){
  const fraction=.16*Math.abs(flow)
  for(const z of [45,75]){
   const i=sea.index({...left,z}),j=sea.index({...right,z})
   if(a.plumes&&b.plumes)for(let k=0;k<4;k++){
    const v=a.plumes.field[k],u=b.plumes.field[k],amount=(v[i]-u[j])*fraction
    v[i]-=amount;u[j]+=amount
   }
   for(const key of ['oxygen','nutrients','algae','debris']){
    const v=a.sea[key],u=b.sea[key],amount=(v[i]-u[j])*fraction
    v[i]-=amount;u[j]+=amount
    if(a.web&&(key==='algae'||key==='debris')){
     const web=(typeof module==='undefined'?FoodWeb:require('./food-web'))
     web.transfer(a,b,amount*web.unit)
    }
   }
  }
 }
 function exchange(w){
  const flow=tide(w)
  cross(w,0,flow,w.basins[0].basin,w.basins[1].basin)
  for(let i=2;i<w.basins.length;i++){
   const gate=w.basins[i-1].basin.branch
   cross(w,i-1,gate.flow,gate,w.basins[i].basin)
  }
 }
 function cross(w,edge,flow,left,right){
  if(!flow)return
  const reverse=flow<0,from=edge+Number(reverse),to=edge+Number(!reverse)
  const src=w.basins[from],dst=w.basins[to],m=reverse?right:left,exit=reverse?left:right
  if((src.t-w.since)%sea.interval===0)mix(src,dst,flow,m,exit)
  if(Math.abs(flow)<.35)return
  for(let i=src.cells.length-1;i>=0;i--){
   const c=src.cells[i]
   if(c.age<1||src.t-c.crossedAt<100||Math.abs(c.z-m.z)>halfDepth||
      (c.x-m.x)**2+(c.y-m.y)**2>(m.radius??radius)**2)continue
   migrate(src,dst,i,from,to,m,exit,!!w.reach)
   w.traffic[edge*2+Number(reverse)]++
   if(c.trips===1)w.travelers++
   if(w.reach?c.homeBasin===to:c.trips%2===0)w.returns++
   const hunter=!!(src.predation&&c.hunter)
   if(hunter)w.hunters++
   w.events.unshift({id:c.id,from,...(w.reach?{to}:{}),t:src.t,z:c.z,hunter,trips:c.trips})
   if(w.events.length>12)w.events.pop()
  }
 }
 // Migration keeps the animal itself and changes its local cues.
 // Region keys may be permanent chart addresses rather than array slots.
 function migrate(src,dst,i,from,to,m,exit,many){
  const c=src.cells[i]
  if(src.web){
   const web=(typeof module==='undefined'?FoodWeb:require('./food-web'))
   web.transfer(src,dst,web.animal(c))
  }
  if(src.nests&&src.basin.id==null)(typeof module==='undefined'?Nests:require('./nests')).leave(src,c)
  src.cells.splice(i,1);dst.cells.push(c)
  dst.origins[c.root]??=src.origins[c.root]
  c.x+=exit.x-m.x
  c.y+=exit.y-m.y
  if(dst.ledges?.relief)(typeof module==='undefined'?Ledges:require('./ledges')).resolve(dst.ledges,c,7)
  if(src.hunt90&&c.hunt90)(typeof module==='undefined'?Hunt:require('./hunter-learning')).interrupt(src,c,'travel')
  const listener=c.temporal?.mind.social
  if(listener){delete listener.orient;delete listener.mark}
  c.track=null;c.alarm=null
  if(c.imagine){
   delete c.imagine.avoid;delete c.imagine.reefMap;delete c.imagine.scout
   if(c.imagine.visibility){c.imagine.visibility.past.length=0;c.imagine.visibility.since=17}
  }
  if(c.graze?.recall)c.graze.recall.file=null
  if(c.graze?.track)c.graze.track=null
  if(c.hydro?.eye)(typeof module==='undefined'?Optic:require('./optic')).cross(c.hydro.eye)
  if(c.shadow)c.shadow.frame=c.shadow.pending=null
  if(src.curiosity){src.curiosity.missed+=c.curiosity.pending.length;c.curiosity.pending.length=0}
  if(src.orchard)(typeof module==='undefined'?Orchards:require('./orchards')).migrate(c)
  const memory=c.places
  if(memory.cells){
   delete memory.cells
   for(const t of c.palate?.traces||[])delete t.cell
  }
  if(many){
   // Upgrade the original pair of memory banks lazily. Only the local
   // bank is available for guiding the next swim.
   memory.offshore??={}
   if(memory.away){memory.offshore[1-from]=memory.away;delete memory.away}
   memory.offshore[from]=memory.records
   memory.records=memory.offshore[to]||[]
   delete memory.offshore[to]
   c.homeBasin??=c.trips%2===1?1-from:from
  }else{
   const here=memory.records
   memory.records=memory.away||[];memory.away=here
  }
  c.crossedAt=src.t;c.trips=(c.trips||0)+1
 }
 function advance(w,observeStroke,observer){
  if(w.ocean)return (typeof module==='undefined'?Frontier:require('./frontier')).advance(w,observeStroke,observer)
  for(const p of w.basins)P.step(p,observeStroke,p===w.basins[w.focus]?observer:undefined)
  exchange(w)
  if(w.lifetimes)(typeof module==='undefined'?Longevity:require('./longevity')).census(w)
 }
 return {connect,expand,extend,migrate,advance,exchange,mix,tide,period,radius,halfDepth}
})()
if(typeof module!=='undefined')module.exports=Passage
