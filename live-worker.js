'use strict'
// The worker owns every basin between init and release. Requests for a
// different swimmer affect the display only, never the simulation order.
let region,liquidStep,ocean,saveKey,ready,db,lastSave=0,generation
let writing=false,pending=false,saveTime=0
function send(data,transfer=[]){
 postMessage({...data,generation},transfer)
}
function persist(){
 if(!db||!saveKey||!ocean)return
 if(writing){pending=true;return}
 const start=performance.now(),owner=generation
 const tx=db.transaction('saves','readwrite')
 tx.objectStore('saves').put(ocean,saveKey)
 saveTime=performance.now()-start
 writing=true
 function done(saved){
  writing=false
  if(owner===generation)send({saved})
  if(pending){pending=false;persist()}
 }
 tx.oncomplete=()=>done(true)
 tx.onabort=()=>done(false)
}
function locate(id){
 if(id!=null)for(const pool of ocean.basins){
  const c=pool.cells.find(c=>c.id===id)
  if(c)return {pool,c}
 }
 return {}
}
onmessage=({data:m})=>{
 try{
  if(m.init){
   generation=m.generation
   if(!ready){importScripts(...m.init);ready=true}
   saveKey=m.key;ocean=m.world;region=liquidStep=undefined
   pending=false
   if(m.logs)SwimFrames.logs(ocean,m.logs)
   if(m.store&&!db){
    const request=indexedDB.open('colony-habitat',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('saves')
    request.onsuccess=()=>{db=request.result}
   }
   lastSave=performance.now()
   send({ready:true})
   return
  }
  if(m.generation!==generation)return
  if(m.release){
   const {pool,c}=locate(m.follow)
   if(pool)ocean.focus=ocean.basins.indexOf(pool)
   send({world:ocean,logs:SwimFrames.logs(ocean),eyes:c&&Retina.last(c.plasticMind)})
   ocean=null
   return
  }
  if(m.save){ocean.basins[ocean.focus].speed=m.speed;persist();return}
  if(m.menu){send({menu:m.menu,regions:SwimFrames.roster(ocean)});return}
  const start=performance.now(),times=[]
  let ticks=0
  while(ticks<m.ticks&&ocean.basins.some(p=>p.cells.length)){
   const before=performance.now()
   Passage.advance(ocean)
   ticks++
   times.push(performance.now()-before)
   if(!m.exact&&performance.now()-start>40)break
  }
  const elapsed=performance.now()-start
  const {pool,c}=locate(m.follow)
  // Focus is only the observer's current basin. Keep it after unfollow.
  if(pool)ocean.focus=ocean.basins.indexOf(pool)
  const p=ocean.basins[ocean.focus]
  if(m.probe){send({t:p.t,elapsed});return}
  const snapshot=performance.now()
  const frame=SwimFrames.capture(p,m.buffer)
  const transfer=[frame.buffer]
  frame.focus=ocean.basins.indexOf(p)
  const key=p.basin.id??p.basin.i
  if(region!==key){
   region=key;liquidStep=undefined
   frame.state.ledges=p.ledges;frame.state.shore95=p.shore95
  }
  if(ocean.ocean)frame.state.explored99=Object.keys(ocean.ocean.visited).length
  if(!p.liquid){frame.dry=true;liquidStep=undefined}
  else if(p.liquid.steps!==liquidStep){
   frame.velocity=p.liquid.v.map(a=>Float32Array.from(a))
   transfer.push(...frame.velocity.map(a=>a.buffer))
   liquidStep=p.liquid.steps
  }
  if(c){
   const f=Retina.last(c.plasticMind)
   if(f){
    frame.inspector=SwimFrames.inspect(p,c)
    // Transfer copies. The committed exposure belongs to the brain.
    frame.eyes={...f,left:f.left.slice(),right:f.right.slice()}
    transfer.push(frame.eyes.left.buffer,frame.eyes.right.buffer)
   }
  }
  frame.subscription=m.subscription
  frame.follow=m.follow
  frame.ticks=ticks;frame.elapsed=elapsed;frame.times=times
  frame.alive=ocean.basins.some(b=>b.cells.length)
  frame.cost={snapshot:performance.now()-snapshot,save:saveTime,optics:Retina.backend()}
  // IDB copies the entire sea synchronously before the transaction starts.
  // Deliver this pose first so the renderer can move during that copy.
  frame.saving=!!(m.store&&db&&!writing&&performance.now()-lastSave>5000)
  frame.sent=performance.timeOrigin+performance.now()
  send(frame,transfer)
  if(frame.saving){lastSave=performance.now();persist()}
 }catch(err){send({failure:String(err.stack||err)})}
}
