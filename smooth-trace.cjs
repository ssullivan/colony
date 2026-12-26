'use strict'
// Run in a disposable browser context against a served Colony page.
async function smoothTrace(warm=15000,period=60000){
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 for(let i=0;i<300&&!live97?.view()?.t;i++)await wait(100)
 const canvas=$('ocean'),gl=canvas.getContext('webgl')
 const ext=gl?.getExtension('WEBGL_debug_renderer_info')
 const gpu=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
 const results={gpu,width:innerWidth,height:innerHeight,seed:p.seed,warm,period,modes:[]}
 const quantile=(a,n)=>+((a.sort((a,b)=>a-b)[Math.ceil(n*a.length)-1]||0).toFixed(2))
 const original=deck.draw
 let times=[],cost=[],latency=[],gesture
 deck.draw=()=>{
  const start=performance.now()
  original()
  if(gesture){latency.push(performance.now()-gesture);gesture=null}
  times.push(start);cost.push(performance.now()-start)
 }
 const capture=canvas.setPointerCapture
 canvas.setPointerCapture=()=>{}
 const pointer={pointerId:1,isPrimary:true,clientX:250,clientY:300}
 function orbit(){
  if(!turn)return
  gesture=performance.now()
  canvas.onpointermove({...pointer,clientX:300+100*Math.sin(gesture/1100),clientY:270+30*Math.cos(gesture/750)})
  requestAnimationFrame(orbit)
 }
 let turn=false
 try{
  for(const mode of ['Orbit','Inspect','Eyes']){
   if(mode==='Orbit'){canvas.onpointerdown(pointer);turn=true;orbit()}
   if(mode==='Inspect'){
    turn=false;canvas.onpointercancel(pointer)
    document.querySelector('[data-mode=inspect]').click()
   }
   if(mode==='Eyes'&&!deck.inspecting())document.querySelector('[data-mode=inspect]').click()
   if(mode==='Eyes'){
    for(let i=0;i<60&&!$('eyes117');i++)await wait(100)
    if(!$('eyes117')){results.issue='No selected swimmer';return results}
    $('eyes117').querySelector('button').click()
   }
   await wait(warm)
   const t=live97.view().t,start=performance.now()
   times=[];cost=[];latency=[]
   await wait(period)
   const seconds=(performance.now()-start)/1000
   const gaps=times.slice(1).map((x,i)=>x-times[i])
   results.modes.push({mode,frames:times.length,fps:+(times.length/seconds).toFixed(1),
    ticks:+((live97.view().t-t)/seconds).toFixed(1),start:t,quality:live97.quality,
    gap95:quantile(gaps,.95),gap99:quantile(gaps,.99),draw95:quantile(cost,.95),
    input95:quantile(latency,.95),summary:$('perf97').textContent,view:document.body.dataset.view,
    eyes:$('lensViewer').open,fish:live97.view().cells.length})
  }
 }finally{deck.draw=original;turn=false;canvas.setPointerCapture=capture}
 return results
}

// node smooth-trace.cjs http://127.0.0.1:8758/ [warm-up ms] [measurement ms]
// Report the actual adapter, including software fallback. Synthetic gestures
// time delivery to draw submission only, not touch-to-photon latency.
if(typeof module!=='undefined'&&require.main===module){
 const {chromium}=require('playwright')
 ;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--enable-gpu']})
  try{
   const page=await browser.newPage({viewport:{width:1440,height:900}})
   await page.goto((process.argv[2]||'http://127.0.0.1:8758/')+'?ocean=1&seed=unified-open-01')
   await page.waitForFunction(()=>typeof live97!=='undefined'&&live97?.view()?.t>1)
   await page.addScriptTag({content:smoothTrace.toString()})
   console.log(await page.evaluate(([warm,period])=>smoothTrace(warm,period),[+process.argv[3]||15000,+process.argv[4]||60000]))
  }finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1})
}
