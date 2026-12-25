'use strict'
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const url=process.argv[2]||'http://127.0.0.1:8697/'
const length=Number(process.argv[3]||1500)
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
 const page=await b.newPage()
 page.on('pageerror',e=>console.error(e.message))
 await page.goto(url+'#lifespan')
 await page.waitForSelector('#family94')
 const result=await page.evaluate(async n=>{
  paused=true
  const worker=new Worker('live-worker.js?width='+W)
  function send(data){
   return new Promise((resolve,reject)=>{
    worker.onmessage=({data:m})=>m.failure?reject(Error(m.failure)):resolve(m)
    worker.onerror=e=>reject(Error(e.message+' '+e.filename+':'+e.lineno))
    worker.postMessage(data)
   })
  }
  const start=structuredClone(strait)
  const init=world=>send({init:liveScripts(),world})
  await init(strait)
  let count=0
  for(const interval of [1,4,16,180,300,499,500]){
   if(count>=n)break
   const ticks=Math.min(interval,n-count)
   const step=send({ticks,exact:true,probe:true})
   for(let i=0;i<ticks;i++)Passage.advance(start)
   await step
   const {world}=await send({release:true})
   count+=ticks
   if(JSON.stringify(start)!==JSON.stringify(world))throw Error('Different world after '+count)
   if(count<n)await init(structuredClone(world))
  }
  worker.terminate()
  return count
 },length)
 assert.equal(result,length)
 console.log('Identical full world at all checkpoints through tick',result)
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
