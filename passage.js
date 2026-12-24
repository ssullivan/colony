'use strict'

// Two independent pond clocks advance together. The only shared state is
// exchanged after both populations have completed their tick.
const Passage=(()=>{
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
   x:i?150:810,y:330,z:60,flow:0}
 }
 function tide(w){
  const [a,b]=w.basins
  const flow=w.open?Math.sin((a.t-w.since)*2*Math.PI/period):0
  a.basin.flow=flow;b.basin.flow=-flow
  if(a.anticipation)a.basin.swell=b.basin.swell=w.open?Math.sin((a.t-w.since)*2*Math.PI/320):0
  return flow
 }
 function connect(a,open=true){
  if(a.basin||!a.navigation)throw Error('Connect a single reef with place memory')
  // Reserve alternating future IDs even when upgrading an old, populous reef.
  a.basin=mouth(0,a.births+1)
  const b=P.pond(a.seed+'-sound',true,a.architecture,'column',a.variants,a.adapt,mouth(1,a.births+2))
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
  // Broad, deeper canopies and less incident light in the sound.
  for(const bed of b.forest.beds){
   bed.radius*=1.25;bed.top+=15;bed.kind=(bed.kind+1)%3
  }
  return {basins:[a,b],since:a.t,focus:0,open,events:[],traffic:[0,0],returns:0,travelers:0,hunters:0}
 }
 // Equal volumes exchanged in each direction. Mixing is conservative for
 // each tracer even on the ebb. Respiration stays with the water it used.
 function mix(a,b,flow){
  const fraction=.16*Math.abs(flow)
  for(const z of [45,75]){
   const i=sea.index({...a.basin,z}),j=sea.index({...b.basin,z})
   if(a.plumes&&b.plumes)for(let k=0;k<4;k++){
    const v=a.plumes.field[k],u=b.plumes.field[k],amount=(v[i]-u[j])*fraction
    v[i]-=amount;u[j]+=amount
   }
   for(const key of ['oxygen','nutrients','algae','debris']){
    const v=a.sea[key],u=b.sea[key],amount=(v[i]-u[j])*fraction
    v[i]-=amount;u[j]+=amount
   }
  }
 }
 function exchange(w){
  const flow=tide(w)
  if(!flow)return
  const from=+(flow<0),src=w.basins[from],dst=w.basins[1-from],m=src.basin
  if((src.t-w.since)%sea.interval===0)mix(src,dst,flow)
  if(Math.abs(flow)<.35)return
  for(let i=src.cells.length-1;i>=0;i--){
   const c=src.cells[i]
   if(c.age<1||src.t-c.crossedAt<100||Math.abs(c.z-m.z)>halfDepth||
      (c.x-m.x)**2+(c.y-m.y)**2>radius**2)continue
   src.cells.splice(i,1);dst.cells.push(c)
   dst.origins[c.root]??=src.origins[c.root]
   c.x+=dst.basin.x-m.x
   c.track=null;c.alarm=null
   if(src.orchard)(typeof module==='undefined'?Orchards:require('./orchards')).migrate(c)
   const memory=c.places
   const here=memory.records
   memory.records=memory.away||[];memory.away=here
   c.crossedAt=src.t;c.trips=(c.trips||0)+1
   w.traffic[from]++
   if(c.trips===1)w.travelers++
   if(c.trips%2===0)w.returns++
   const hunter=!!(src.predation&&c.hunter)
   if(hunter)w.hunters++
   w.events.unshift({id:c.id,from,t:src.t,z:c.z,hunter,trips:c.trips})
   if(w.events.length>12)w.events.pop()
  }
 }
 function advance(w){
  for(const p of w.basins)P.step(p)
  exchange(w)
 }
 return {connect,advance,exchange,mix,tide,period,radius,halfDepth}
})()
if(typeof module!=='undefined')module.exports=Passage
