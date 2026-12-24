'use strict'

// Large hybrid populations can exceed localStorage. Keep the older local
// save intact while moving the active pond to a single IndexedDB record.
const PondStorage=(()=>{
 let db,latest=0
 const fallback='colony.pond.v21'
 async function read(){
  try{
   const stored=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('colony-habitat',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('saves')
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(Error('Storage busy'))
    request.onsuccess=()=>{
     db=request.result
     const get=db.transaction('saves').objectStore('saves').get('pond')
     get.onsuccess=()=>resolve(get.result)
     get.onerror=()=>reject(get.error)
    }
   })
   if(stored)return stored
  }catch{db=null}
  for(const v of [21,11,10,6,5,4,2,1]){
   try{
    const item=localStorage.getItem('colony.pond.v'+v)
    if(item)return JSON.parse(item)
   }catch{}
  }
 }
 function write(pond,status){
  const id=++latest
  status.textContent='Saving…'
  const report=text=>{if(id===latest)status.textContent=text}
  const success=()=>report('Saved on this device')
  const failed=()=>report('Save unavailable · keep this tab open')
  try{
   if(!db){localStorage.setItem(fallback,JSON.stringify(pond));success();return}
   const tx=db.transaction('saves','readwrite')
   tx.objectStore('saves').put(pond,'pond')
   tx.oncomplete=success;tx.onabort=failed
  }catch{failed()}
 }
 return {read,write}
})()
