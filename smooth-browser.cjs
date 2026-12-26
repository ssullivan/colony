'use strict'
// Observe one copy, leave the other unwatched. Compare the complete sea
// across a worker restart. A third path checks the in-page sensor viewer.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.argv[2]||'http://127.0.0.1:8758/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:850,height:600}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.setDefaultTimeout(90000)
  await page.goto(base+'?ocean=1&seed=unified-open-01')
  await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.view()?.t>1)
  await page.evaluate(()=>$('toggleTime').click())
  await page.waitForFunction(()=>paused&&!live97.active)
  const results=await page.evaluate(async()=>{
   const check=(v,msg)=>{if(!v)throw Error(msg)}
   const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])
   const control=structuredClone(strait)
   let watched=structuredClone(strait)
   const id=control.basins[control.focus].cells[0].id,rows=[]
   for(let generation=1;generation<=2;generation++){
    const w=new Worker('live-worker.js?width='+W)
    const send=payload=>new Promise((resolve,reject)=>{
     w.onerror=e=>reject(Error(e.message))
     w.onmessage=({data:m})=>m.failure?reject(Error(m.failure)):resolve(m)
     w.postMessage({...payload,generation})
    })
    await send({init:liveScripts(),world:watched})
    for(let i=0;i<6;i++){
     const reply=send({ticks:1,exact:true,follow:id,subscription:i})
     Passage.advance(control)
     const f=await reply,c=control.basins.flatMap(b=>b.cells).find(c=>c.id===id)
     const eye=Retina.last(c.plasticMind)
     check(f.subscription===i&&f.generation===generation&&f.inspector.id===id&&eye.t===f.eyes.t,'identity')
     check(!f.inspector.plasticMind.adapters&&!f.inspector.plasticMind.genes,'private weights')
     for(const key of ['left','right','focus','command'])check(same(eye[key],f.eyes[key]),key)
     check(same(f.inspector.plasticMind.last.motor,c.plasticMind.last.motor),'motor')
     if(i===2)check((await send({menu:1})).regions.length===control.basins.length,'roster')
     rows.push(f.cost.optics)
    }
    const {world,eyes}=await send({release:true,follow:id})
    check(same(eyes.left,Retina.last(control.basins.flatMap(b=>b.cells).find(c=>c.id===id).plasticMind).left),'last stroke')
    check(JSON.stringify(world)===JSON.stringify(control),'worker altered the ocean')
    watched=world
    w.terminate()
   }
   return rows
  })
  assert.deepEqual(errors,[])
  console.log('Same eyes, lenses, motors and full worlds across two worker runs',results)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
