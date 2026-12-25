'use strict'
// Replay identical pointer input on a stationary sea. Supply a checkout
// directory as argv[2] to run the same driver on an earlier version.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true})
  page.on('pageerror',e=>console.error(e))
  await page.goto(pathToFileURL((process.argv[2]||__dirname)+'/index.html').href+'#lifespan')
  await page.waitForSelector('#family94')
  const run=await page.evaluate(async()=>{
   paused=true;$('languageLab').close()
   const el=$('ocean'),gl=el.getContext('webgl')
   for(let i=0;i<60;i++)Passage.advance(strait)
   const results={}
   const raf=()=>new Promise(r=>requestAnimationFrame(r))
   const capture=el.setPointerCapture
   el.setPointerCapture=()=>{}
   for(const view of ['orbit','drift']){
    const button=document.querySelector('#cameras [data-view="'+view+'"]')
    if(!button||button.hidden)continue
    button.click()
    const event=i=>({pointerId:5,isPrimary:true,clientX:120+i*2*Math.PI/(48*.007),clientY:380+Math.sin(i*Math.PI/24)*27})
    el.onpointerdown(event(0))
    let last=await raf()
    const times=[]
    for(let i=1;i<=52;i++){
     el.onpointermove(event(i))
     const end=await raf()
     if(i>4)times.push(end-last)
     last=end
    }
    el.onpointerup(event(52))
    if(gl.getError())throw Error('WebGL error')
    times.sort((a,b)=>a-b)
    results[view]={width:el.width,height:el.height,median:times[24],p95:times[45]}
   }
   el.setPointerCapture=capture
   return results
  })
  console.log(run)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
