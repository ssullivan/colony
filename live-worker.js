'use strict'
// The worker owns all basins between init and release. One request in
// flight bounds latency, including at high simulation speeds.
let region,liquidStep, ocean,ready,db,lastSave=0
function persist(){
 if(!db)return
 const tx=db.transaction('saves','readwrite')
 tx.objectStore('saves').put(ocean,ocean.ocean?'ocean99:'+ocean.ocean.seed:TankWidth===960?'pond':'wide70')
 tx.oncomplete=()=>postMessage({saved:true})
 tx.onabort=()=>postMessage({saved:false})
}
onmessage=({data:m})=>{
 try{
  if(m.init){
   if(!ready){
    importScripts(...m.init)
    ready=true
   }
   ocean=m.world;region=liquidStep=undefined
   if(m.logs)SwimFrames.logs(ocean,m.logs)
   if(m.store&&!db){
    const request=indexedDB.open('colony-habitat',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('saves')
    request.onsuccess=()=>{db=request.result}
   }
   lastSave=performance.now()
   postMessage({ready:true})
   return
  }
  if(m.release){
   postMessage({world:ocean,logs:SwimFrames.logs(ocean)})
   ocean=null
   return
  }
  if(m.save){ocean.basins[ocean.focus].speed=m.speed;persist();return}
  const start=performance.now()
  let ticks=0
  while(ticks<m.ticks&&ocean.basins.some(p=>p.cells.length)){
   Passage.advance(ocean)
   ticks++
   if(!m.exact&&performance.now()-start>40)break
  }
  const elapsed=performance.now()-start
  if(m.store&&performance.now()-lastSave>5000){
   lastSave=performance.now();persist()
  }
  const p=ocean.basins[ocean.focus]
  if(m.probe)postMessage({t:p.t,elapsed})
  else{
   const frame=SwimFrames.capture(p,m.buffer)
   if(ocean.ocean){
    frame.state.explored99=Object.keys(ocean.ocean.visited).length
    if(region!==p.basin.id){
     region=p.basin.id;liquidStep=undefined
     frame.state.ledges=p.ledges;frame.state.shore95=p.shore95
    }
    if(!p.liquid){frame.dry=true;liquidStep=undefined}
   }
   frame.ticks=ticks;frame.elapsed=elapsed
   frame.alive=ocean.basins.some(b=>b.cells.length)
   const transfer=[frame.buffer]
   if(p.liquid&&p.liquid.steps!==liquidStep){
    frame.velocity=p.liquid.v.map(a=>Float32Array.from(a))
    transfer.push(...frame.velocity.map(a=>a.buffer))
    liquidStep=p.liquid.steps
   }
   postMessage(frame,transfer)
  }
 }catch(err){postMessage({failure:String(err.stack||err)})}
}
