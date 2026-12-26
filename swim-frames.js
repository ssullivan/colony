'use strict'

// A display snapshot has no authority over the pond. Only animal transforms
// are interpolated. Births, meals, terrain, and deaths change on a real tick.
const SwimFrames=(()=>{
 const stride=8
 function capture(p,buffer){
  const silver=p.web?.shoal?.fish??[],count=p.cells.length+silver.length
  if(!buffer||buffer.byteLength<count*stride*4)buffer=new ArrayBuffer(Math.max(128,2*count)*stride*4)
  const pose=new Float32Array(buffer)
  let i=0
  function put(c){
   pose[i++]=c.x;pose[i++]=c.y;pose[i++]=c.z;pose[i++]=c.a
   pose[i++]=c.pitch||0;pose[i++]=c.roll||0;pose[i++]=c.stroke??(.31*p.t+c.id*3)
   pose[i++]=c.vz||0
  }
  const cells=p.cells.map(c=>{
   put(c)
   const {id,age,hunter,g,family,arms,flare,alarm,effort,digest,surfacing,bank,body,gut}=c
   return {rivalSize:c.rival?Rivals.size(c):undefined,patient:c.patient?{glow:c.patient.glow,power:c.patient.power}:undefined,look100:c.morph100?LifeHistory.appearance(p,c):undefined,id,age,hunter,g,family,arms,flare,alarm,effort,digest,surfacing,bank:!!bank,due:!!c.due,
    body:{breath:body.breath,phase:body.phase,distress:body.distress,pressure:body.pressure},
    gut:{full:gut.full,packets:gut.packets.length?[{age:gut.packets.at(-1).age}]:[]},
    lastReaction:Tasting.last(c),nest:{load:c.nest?.load},imagine:{active:{arm:c.imagine?.active?.arm}}}
  })
  const fish=silver.map(c=>{put(c);return {id:c.id,age:c.age}})
  const food=p.food.map(({x,y,z,kind,pod,expires,payload,orchard,bud,mineral,sifted})=>
   ({x,y,z,kind,pod:pod?{mysid:pod.mysid,phase:pod.phase,heading:pod.heading,energy:pod.energy}:null,expires,payload,orchard,bud,mineral,sifted}))
  // Only transfer the small current grid when its four-tick solve advances.
  const state={t:p.t,weather:p.weather,cells,food,forest:p.forest,basin:p.basin,grounds:p.grounds,
   orchard:{beds:p.orchard.beds},reef86:p.reef86,silt:{sand:p.silt.sand,clouds:p.silt.clouds},
   nests:{free:true,objects:p.nests.objects},language:{waves:p.language.waves,hide:p.language.hide},
   web:{shoal:{fish}}}
  return {state,buffer}
 }
 const keys=['x','y','z','a','pitch','roll','stroke','vz']
 const wrap=(v,w)=>v-w*Math.round(v/w)
 function pair(base,old,frame,now){
  const pool={...base,...frame.state}
  const pose=new Float32Array(frame.buffer)
  if(pool.basin?.id!=null){
   if(!frame.state.ledges){pool.ledges=old.ledges;pool.shore95=old.shore95}
   if(old.basin.id!==pool.basin.id)old={...pool,cells:[],web:{shoal:{fish:[]}}}
  }
  if(frame.dry)pool.liquid=null
  else if(frame.velocity)pool.liquid={v:frame.velocity}
  else pool.liquid=old.liquid
  const offsets=new Float32Array(pose.length)
  const animals=[...pool.cells,...pool.web.shoal.fish]
  let i=0
  function group(current,previous){
   const byId=new Map(previous.map(o=>[o.id,o]))
   for(const c of current){
    const from=byId.get(c.id)
    for(let k=0;k<stride;k++,i++){
     const delta=(from?.[keys[k]]??pose[i])-pose[i]
     offsets[i]=k===0?wrap(delta,W):k===1?wrap(delta,H):k===3||k===5||k===6?wrap(delta,2*Math.PI):delta
    }
   }
  }
  group(pool.cells,old.cells);group(pool.web.shoal.fish,old.web.shoal.fish)
  const duration=Math.min(140,Math.max(22,frame.interval))
  function sample(t){
   const u=Math.max(0,Math.min(1,1-(t-now)/duration))
   pool.displayTime=pool.t-u*(pool.t-(old.displayTime??old.t))
   let j=0
   for(const c of animals){
    for(const k of keys){c[k]=pose[j]+offsets[j]*u;j++}
    c.x=(c.x+W)%W;c.y=(c.y+H)%H
   }
   return u
  }
  sample(now)
  return {pool,sample,buffer:frame.buffer}
 }
 // Bounded inspector histories live outside saves and learned weights.
 // Ship them only on handoff. Structured cloning preserves key identity
 // when the keys and the world travel in a single message.
 function logs(world,restore){
  const maps=[Hunt,Dreaming,Social,Digestion,Relearning,Fanout,Personal,Tasting]
  if(restore){
   for(const [i,key,value] of restore)maps[i].displayLog.set(key,value)
   return
  }
  const rows=[]
  function collect(i,key){
   const log=maps[i].displayLog
   if(log.has(key))rows.push([i,key,log.get(key)])
  }
  for(const pool of world.basins){
   collect(0,pool)
   for(const c of pool.cells){
    collect(1,c.temporal?.mind);collect(2,c.temporal?.mind.social)
    collect(3,c.palate);collect(4,c.palate?.flex);collect(5,c.fly)
    collect(6,c.personal?.taste);collect(7,c.mouth)
   }
  }
  return rows
 }
 return {capture,pair,logs}
})()
