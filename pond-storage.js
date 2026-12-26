'use strict'

// Large hybrid populations can exceed localStorage. Keep the older local
// save intact while moving the active pond to a single IndexedDB record.
const oceanQuery=new URLSearchParams(location.search)
const OceanSeed=TankWidth===1440&&oceanQuery.get('ocean')==='1'?
 (oceanQuery.get('seed')?.trim().slice(0,40)||'delta'):null
// Leave historical ponds intact. Live tests always open the current brain.
const OceanThinking='unified'
const PondStorage=(()=>{
 let db,latest=0
 const format=Spectral.enabled?'cones-256-v1':'stereo-g'+Spectral.grayBits+'-256-v1'
 const key=format+VisualCortex.key+(FoodLooks.enabled?':shapes':'')+(OceanSeed?':ocean:'+OceanSeed:':pond:'+TankWidth)
 const fallback='colony.'+key
 async function read(){
  try{
   const stored=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('colony-habitat',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('saves')
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(Error('Storage busy'))
    request.onsuccess=()=>{
     db=request.result
     const get=db.transaction('saves').objectStore('saves').get(key)
     get.onsuccess=()=>resolve(get.result)
     get.onerror=()=>reject(get.error)
    }
   })
   if(stored)return stored
  }catch{db=null}
  try{return JSON.parse(localStorage.getItem(fallback))}catch{return}
 }
 function write(pond,status){
  const id=++latest
  status.textContent='Saving…'
  const report=text=>{if(id===latest)status.textContent=text}
  const success=()=>report('Saved on this device')
  const failed=()=>report('Save unavailable · keep this tab open')
  try{
   if(!db){localStorage.setItem(fallback,JSON.stringify(pond,VisualCortex.key?(_,v)=>ArrayBuffer.isView(v)?Array.from(v):v:null));success();return}
   const tx=db.transaction('saves','readwrite')
   tx.objectStore('saves').put(pond,key)
   tx.oncomplete=success;tx.onabort=failed
  }catch{failed()}
 }
 return {read,write,key,format,available:()=>!!db}
})()
