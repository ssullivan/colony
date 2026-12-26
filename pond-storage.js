'use strict'

// Large hybrid populations can exceed localStorage. Keep the older local
// save intact while moving the active pond to a single IndexedDB record.
const oceanQuery=new URLSearchParams(location.search)
const OceanSeed=TankWidth===1440&&oceanQuery.get('ocean')==='1'?
 (oceanQuery.get('seed')?.trim().slice(0,40)||'delta'):null
// Controls on the same seed must not overwrite or resume one another.
const OceanThinking=['inherited','imagine','scrambled','motivation','noReward','plastic','world','worldFixed','bus','workspace2','workspace4','workspace','workspace16','reflect','reflectOnce','reflectSilent','reflectShuffle','reflectFrozen',
 'planning','oneStroke','deliberate','noReview','trained','shuffled','adaptive','fixedGate','blindGate','once','swarm'].includes(oceanQuery.get('thinking'))?
 oceanQuery.get('thinking'):'loop'
const PondStorage=(()=>{
 let db,latest=0
 const wide=TankWidth!==960,oceanKey=OceanThinking==='loop'?'ocean99:':'thinking:'+OceanThinking+':'
 const key=OceanSeed?oceanKey+OceanSeed:wide?'wide70':'pond'
 const fallback=OceanSeed?'colony.'+key:wide?'colony.wide70':'colony.pond.v21'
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
  if(wide){try{return JSON.parse(localStorage.getItem(fallback))}catch{return}}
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
   tx.objectStore('saves').put(pond,key)
   tx.oncomplete=success;tx.onabort=failed
  }catch{failed()}
 }
 return {read,write,key,available:()=>!!db}
})()
